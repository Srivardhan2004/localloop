import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import {
  createCustomBusinessRequestSchema,
  parseCustomRequestsSetting,
  sortCustomRequestsNewestFirst,
  type CustomBusinessRequest,
} from "@/lib/custom-requests/store";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", "custom_business_requests")
    .maybeSingle();

  const all = parseCustomRequestsSetting(data?.value);
  const mine = sortCustomRequestsNewestFirst(
    all.filter((r) => r.requesterUserId === ctx.userId)
  ).map((r) => ({
    id: r.id,
    businessName: r.businessName,
    businessCategory: r.businessCategory,
    city: r.city,
    branchesNeeded: r.branchesNeeded,
    staffNeeded: r.staffNeeded,
    requestedModules: r.requestedModules,
    message: r.message,
    status: r.status,
    adminReply: r.adminReply,
    implementationChecklist: r.implementationChecklist,
    linkedBusinessName: r.linkedBusinessName,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));

  return NextResponse.json({ requests: mine });
}

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`custom-req:${ctx.userId}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createCustomBusinessRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request details." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminClient();
  const owned = ctx.ownedBusinesses[0] ?? null;
  const now = new Date().toISOString();

  const entry: CustomBusinessRequest = {
    id: `creq_${crypto.randomUUID().slice(0, 12)}`,
    requesterUserId: ctx.userId,
    ownerName: d.ownerName,
    businessName: d.businessName,
    businessCategory: d.businessCategory,
    phone: d.phone,
    email: d.email || ctx.email || "",
    city: d.city,
    branchesNeeded: d.branchesNeeded,
    staffNeeded: d.staffNeeded,
    requestedModules: d.requestedModules,
    message: d.message,
    status: "new",
    adminReply: "",
    adminNotes: "",
    businessDossier: `Owner: ${d.ownerName} | Shop: ${d.businessName} (${d.city}) | Branches: ${d.branchesNeeded} | Staff: ${d.staffNeeded}`,
    implementationChecklist: [
      { id: "step-review", title: "Review custom business requirements & call owner", done: false },
      { id: "step-workspace", title: "Configure shop profile, modules & branch structure", done: false },
      { id: "step-deploy", title: "Verify custom setup live with business owner", done: false },
    ],
    linkedBusinessId: owned?.id ?? null,
    linkedBusinessName: owned?.name ?? null,
    createdAt: now,
    updatedAt: now,
  };

  const { data: existingRow } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", "custom_business_requests")
    .maybeSingle();

  const existing = parseCustomRequestsSetting(existingRow?.value);
  const nextList = [entry, ...existing].slice(0, 300);

  const { error: upsertErr } = await admin.from("platform_settings").upsert(
    {
      key: "custom_business_requests",
      value: { requests: nextList },
      description: "Custom Business requests & Super Admin client implementation desk",
      updated_by: ctx.userId,
    },
    { onConflict: "key" }
  );

  if (upsertErr) {
    return NextResponse.json(
      { error: "Could not save your custom business request." },
      { status: 500 }
    );
  }

  // Mirror cleanly into support_tickets so audit & ticket dashboards see it too
  try {
    await admin.from("support_tickets").insert({
      reporter_user_id: ctx.userId,
      business_id: owned?.id ?? null,
      subject: `[Custom Business] ${d.businessName} (${d.city})`,
      description: `Owner: ${d.ownerName} (${d.phone}) · Branches: ${d.branchesNeeded} · Staff: ${d.staffNeeded} · Modules: ${d.requestedModules.join(", ") || "Custom"} · Note: ${d.message}`,
      priority: "high",
      status: "open",
    });
  } catch {
    // Non-blocking audit mirror
  }

  return NextResponse.json({
    ok: true,
    request: {
      id: entry.id,
      businessName: entry.businessName,
      status: entry.status,
      createdAt: entry.createdAt,
    },
    message:
      "Custom Business request sent to Super Admin! Track implementation updates right here or contact Srivardhandyavanapelli4@gmail.com.",
  });
}
