import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminBusinessDecisionSchema } from "@/lib/validators/phase2";

const ACTION_TO_STATUS = {
  approve: "approved",
  reactivate: "approved",
  reject: "rejected",
  suspend: "suspended",
} as const;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ businessId: string }> }
) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "super_admin")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { businessId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = adminBusinessDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid decision payload." },
      { status: 400 }
    );
  }

  const { action, reason } = parsed.data;
  const nextStatus = ACTION_TO_STATUS[action];

  if ((action === "reject" || action === "suspend") && !reason.trim()) {
    return NextResponse.json(
      { error: `Please provide a reason before marking a business as ${nextStatus}.` },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  const updatePayload: Record<string, unknown> = {
    approval_status: nextStatus,
    is_active: nextStatus !== "suspended",
  };

  if (nextStatus === "approved") {
    updatePayload.approved_at = nowIso;
    updatePayload.approved_by = ctx.userId;
  }

  // Try updating with rejection_reason (requires 0002 migration); fallback if column not added yet
  let updateResult = await admin
    .from("businesses")
    .update({
      ...updatePayload,
      rejection_reason: nextStatus === "approved" ? null : reason || null,
    })
    .eq("id", businessId)
    .select("id, name, approval_status")
    .maybeSingle();

  if (updateResult.error?.message?.includes("rejection_reason")) {
    updateResult = await admin
      .from("businesses")
      .update(updatePayload)
      .eq("id", businessId)
      .select("id, name, approval_status")
      .maybeSingle();
  }

  if (updateResult.error || !updateResult.data) {
    return NextResponse.json(
      { error: updateResult.error?.message ?? "Business not found." },
      { status: updateResult.error ? 500 : 404 }
    );
  }

  await admin.from("audit_logs").insert({
    actor_user_id: ctx.userId,
    business_id: businessId,
    action: `business.${action}`,
    entity_type: "business",
    entity_id: businessId,
    metadata: {
      next_status: nextStatus,
      reason: reason || null,
    },
  });

  return NextResponse.json({ ok: true, business: updateResult.data });
}
