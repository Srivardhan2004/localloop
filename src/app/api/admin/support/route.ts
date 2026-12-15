import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createSupportTicketSchema,
  updatePilotSettingsSchema,
  updateSupportTicketSchema,
} from "@/lib/validators/phase10";

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "super_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();
  const [ticketsRes, settingsRes, auditRes] = await Promise.all([
    admin
      .from("support_tickets")
      .select(
        "id, subject, description, priority, status, admin_notes, created_at, updated_at, businesses(name), user_profiles!support_tickets_reporter_user_id_fkey(full_name, email)"
      )
      .order("created_at", { ascending: false })
      .limit(60),
    admin
      .from("platform_settings")
      .select("key, value, updated_at")
      .eq("key", "pilot_config")
      .maybeSingle(),
    admin
      .from("audit_logs")
      .select(
        "id, action, entity_type, entity_id, metadata, created_at, businesses(name), user_profiles!audit_logs_actor_user_id_fkey(full_name, email)"
      )
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (ticketsRes.error) {
    return NextResponse.json(
      {
        error:
          "Phase 10 support tables are not ready yet. Run 0010_phase10_super_admin.sql in Supabase SQL Editor.",
        migrationMissing: true,
        auditLogs: auditRes.data ?? [],
      },
      { status: 503 }
    );
  }

  return NextResponse.json({
    tickets: ticketsRes.data ?? [],
    pilotConfig: settingsRes.data?.value ?? {
      pilot_enabled: true,
      auto_approve_businesses: false,
      default_daily_message_limit: 500,
      require_admin_approval: true,
    },
    auditLogs: auditRes.data ?? [],
  });
}

export async function POST(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createSupportTicketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid support ticket." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminClient();
  const { data: ticket, error } = await admin
    .from("support_tickets")
    .insert({
      reporter_user_id: ctx.userId,
      business_id: d.businessId ?? ctx.ownedBusinesses[0]?.id ?? null,
      subject: d.subject,
      description: d.description,
      priority: d.priority,
    })
    .select("*")
    .single();

  if (error || !ticket) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create support ticket." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ticket }, { status: 201 });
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

  const parsed = updateSupportTicketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid ticket update." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminClient();
  const isResolved = d.status === "resolved" || d.status === "closed";

  const { data: ticket, error } = await admin
    .from("support_tickets")
    .update({
      status: d.status,
      admin_notes: d.adminNotes || null,
      resolved_by: isResolved ? ctx.userId : null,
      resolved_at: isResolved ? new Date().toISOString() : null,
    })
    .eq("id", d.ticketId)
    .select("*")
    .maybeSingle();

  if (error || !ticket) {
    return NextResponse.json(
      { error: error?.message ?? "Support ticket not found." },
      { status: error ? 500 : 404 }
    );
  }

  await admin.from("audit_logs").insert({
    actor_user_id: ctx.userId,
    business_id: ticket.business_id,
    action: `support_ticket.${d.status}`,
    entity_type: "support_ticket",
    entity_id: ticket.id,
    metadata: { admin_notes: d.adminNotes || null },
  });

  return NextResponse.json({ ticket });
}

export async function PUT(request: Request) {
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

  const parsed = updatePilotSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings payload." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const value = {
    pilot_enabled: d.pilotEnabled,
    auto_approve_businesses: d.autoApproveBusinesses,
    default_daily_message_limit: d.defaultDailyMessageLimit,
    require_admin_approval: d.requireAdminApproval,
  };

  const admin = createAdminClient();
  const { error } = await admin.from("platform_settings").upsert({
    key: "pilot_config",
    value,
    updated_by: ctx.userId,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to save pilot settings." },
      { status: 500 }
    );
  }

  await admin.from("audit_logs").insert({
    actor_user_id: ctx.userId,
    action: "platform_settings.pilot_config",
    entity_type: "platform_settings",
    entity_id: "pilot_config",
    metadata: value,
  });

  return NextResponse.json({ ok: true, pilotConfig: value });
}
