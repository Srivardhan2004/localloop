import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { slugifyBusinessName } from "@/lib/auth/phone";
import {
  adminUpdateCustomRequestSchema,
  createCustomBusinessRequestSchema,
  parseCustomRequestsSetting,
  sortCustomRequestsNewestFirst,
  type CustomBusinessRequest,
} from "@/lib/custom-requests/store";
import { createAdminClient } from "@/lib/supabase/admin";

async function loadAllCustomRequests(admin: ReturnType<typeof createAdminClient>) {
  const { data } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", "custom_business_requests")
    .maybeSingle();
  return sortCustomRequestsNewestFirst(parseCustomRequestsSetting(data?.value));
}

async function saveAllCustomRequests(
  admin: ReturnType<typeof createAdminClient>,
  requests: CustomBusinessRequest[],
  actorId: string
) {
  return admin.from("platform_settings").upsert(
    {
      key: "custom_business_requests",
      value: { requests },
      description: "Custom Business requests & Super Admin client implementation desk",
      updated_by: actorId,
    },
    { onConflict: "key" }
  );
}

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "super_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();
  const [requests, bizRes, catRes] = await Promise.all([
    loadAllCustomRequests(admin),
    admin
      .from("businesses")
      .select("id, name, slug, city, approval_status, enabled_modules")
      .order("created_at", { ascending: false })
      .limit(200),
    admin
      .from("business_categories")
      .select("id, slug, name")
      .eq("is_active", true)
      .order("name", { ascending: true }),
  ]);

  return NextResponse.json({
    requests,
    businesses: bizRes.data ?? [],
    categories: catRes.data ?? [],
  });
}

/** Super Admin can manually log a new client inquiry / project note from a phone/WhatsApp call */
export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "super_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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
      { error: parsed.error.issues[0]?.message ?? "Invalid client entry." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminClient();
  const existing = await loadAllCustomRequests(admin);
  const now = new Date().toISOString();

  const entry: CustomBusinessRequest = {
    id: `creq_${crypto.randomUUID().slice(0, 12)}`,
    requesterUserId: ctx.userId,
    ownerName: d.ownerName,
    businessName: d.businessName,
    businessCategory: d.businessCategory,
    phone: d.phone,
    email: d.email || "",
    city: d.city,
    branchesNeeded: d.branchesNeeded,
    staffNeeded: d.staffNeeded,
    requestedModules: d.requestedModules,
    message: d.message,
    status: "in_review",
    adminReply: "Your custom setup is now tracked in Super Admin Client Desk.",
    adminNotes: "",
    businessDossier: `Owner: ${d.ownerName} | Mobile: ${d.phone} | Shop: ${d.businessName} (${d.city})`,
    implementationChecklist: [
      { id: "step-scope", title: "Finalize custom scope & modules", done: false },
      { id: "step-build", title: "Configure custom dashboard & branch rules", done: false },
    ],
    linkedBusinessId: null,
    linkedBusinessName: null,
    createdAt: now,
    updatedAt: now,
  };

  const { error } = await saveAllCustomRequests(
    admin,
    [entry, ...existing],
    ctx.userId
  );
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, request: entry });
}

export async function PATCH(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "super_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = adminUpdateCustomRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminClient();
  const list = await loadAllCustomRequests(admin);
  const idx = list.findIndex((r) => r.id === d.id);
  if (idx === -1) {
    return NextResponse.json(
      { error: "Custom business request not found." },
      { status: 404 }
    );
  }

  const current = { ...list[idx] };
  const now = new Date().toISOString();

  if (d.status !== undefined) current.status = d.status;
  if (d.adminReply !== undefined) current.adminReply = d.adminReply;
  if (d.adminNotes !== undefined) current.adminNotes = d.adminNotes;
  if (d.businessDossier !== undefined) current.businessDossier = d.businessDossier;
  if (d.requestedModules !== undefined) current.requestedModules = d.requestedModules;
  if (d.implementationChecklist !== undefined) {
    current.implementationChecklist = d.implementationChecklist;
  }

  if (d.linkedBusinessId !== undefined) {
    current.linkedBusinessId = d.linkedBusinessId;
    if (d.linkedBusinessId) {
      const { data: biz } = await admin
        .from("businesses")
        .select("name")
        .eq("id", d.linkedBusinessId)
        .maybeSingle();
      current.linkedBusinessName = biz?.name ?? null;
    } else {
      current.linkedBusinessName = null;
    }
  }

  // Action: Provision a brand-new custom business workspace directly for the requester
  if (d.action === "create_business" && !current.linkedBusinessId) {
    const { data: cat } = await admin
      .from("business_categories")
      .select("id")
      .eq("slug", current.businessCategory)
      .maybeSingle();
    const { data: fallbackCat } = cat
      ? { data: cat }
      : await admin
          .from("business_categories")
          .select("id")
          .eq("is_active", true)
          .limit(1)
          .maybeSingle();

    if (fallbackCat?.id) {
      const slug = `${slugifyBusinessName(current.businessName)}-${crypto.randomUUID().slice(0, 5)}`;
      const enabledMap = Object.fromEntries(
        current.requestedModules.map((m) => [m, true])
      );
      const { data: createdBiz, error: bizErr } = await admin
        .from("businesses")
        .insert({
          owner_id: current.requesterUserId,
          category_id: fallbackCat.id,
          name: current.businessName,
          slug,
          phone: current.phone,
          city: current.city,
          approval_status: "approved",
          approved_by: ctx.userId,
          approved_at: now,
          enabled_modules: enabledMap,
        })
        .select("id, name, slug")
        .single();

      if (bizErr || !createdBiz) {
        return NextResponse.json(
          { error: bizErr?.message ?? "Failed to create custom business." },
          { status: 400 }
        );
      }

      // Ensure owner role + primary branch exist
      await admin.from("user_roles").upsert(
        { user_id: current.requesterUserId, role: "business_owner" },
        { onConflict: "user_id,role" }
      );
      await admin.from("branches").insert({
        business_id: createdBiz.id,
        name: "Main Branch",
        address: current.city,
        phone: current.phone,
        is_primary: true,
        is_active: true,
      });

      current.linkedBusinessId = createdBiz.id;
      current.linkedBusinessName = createdBiz.name;
      if (current.status === "new" || current.status === "in_review") {
        current.status = "implementing";
      }
      if (!current.adminReply) {
        current.adminReply = `Your custom workspace "${createdBiz.name}" (Business ID: ${createdBiz.slug}) has been initialized by Super Admin!`;
      }
    }
  }

  // Action: Apply selected custom modules directly to the linked Business
  if (d.action === "apply_modules" && current.linkedBusinessId) {
    const enabledMap = Object.fromEntries(
      current.requestedModules.map((m) => [m, true])
    );
    const { error: modErr } = await admin
      .from("businesses")
      .update({ enabled_modules: enabledMap })
      .eq("id", current.linkedBusinessId);
    if (modErr) {
      return NextResponse.json({ error: modErr.message }, { status: 400 });
    }
  }

  current.updatedAt = now;
  list[idx] = current;

  const { error: saveErr } = await saveAllCustomRequests(admin, list, ctx.userId);
  if (saveErr) {
    return NextResponse.json({ error: saveErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, request: current });
}
