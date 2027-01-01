import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  updateBusinessProfileSchema,
  updateBusinessUpiSchema,
} from "@/lib/validators/phase2";

export async function GET() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  const supabase = await createClient();
  const { data: branches, error: branchErr } = await supabase
    .from("business_branches")
    .select("id, name, address, phone_e164, is_primary, is_active, created_at")
    .eq("business_id", business.id)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: true });

  if (branchErr) {
    return NextResponse.json(
      { error: "Failed to load branches." },
      { status: 500 }
    );
  }

  return NextResponse.json({ business, branches: branches ?? [] });
}

export async function PATCH(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = updateBusinessProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid business settings." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const supabase = await createClient();

  const { error: bizUpdateErr } = await supabase
    .from("businesses")
    .update({
      name: data.name,
      description: data.description || null,
      phone_e164: data.phone,
      city: data.city,
      state: data.state || null,
      pincode: data.pincode || null,
      address: data.address || null,
      ...(data.operatingHours ? { operating_hours: data.operatingHours } : {}),
    })
    .eq("id", business.id)
    .eq("owner_id", ctx.userId);

  if (bizUpdateErr) {
    return NextResponse.json(
      { error: bizUpdateErr.message || "Failed to update business profile." },
      { status: 500 }
    );
  }

  const settingsPatch: Record<string, unknown> = {};
  if (typeof data.taxEnabled === "boolean") {
    settingsPatch.tax_enabled = data.taxEnabled;
  }
  if (typeof data.loyaltyEnabled === "boolean") {
    settingsPatch.loyalty_enabled = data.loyaltyEnabled;
  }
  if (
    data.enabledModules ||
    data.upiId !== undefined ||
    data.upiQrImage !== undefined ||
    data.customReceiptNote !== undefined
  ) {
    const existingModules =
      (business.settings?.enabled_modules as Record<string, unknown>) ?? {};
    const nextModules: Record<string, unknown> = {
      ...existingModules,
      ...(data.enabledModules ?? {}),
    };
    if (data.upiId) {
      nextModules.upi_id = data.upiId;
    } else if (data.upiId === "") {
      delete nextModules.upi_id;
    } else if (business.settings?.upi_id) {
      nextModules.upi_id = business.settings.upi_id;
    }

    if (data.upiQrImage) {
      nextModules.upi_qr_image = data.upiQrImage;
    } else if (data.upiQrImage === "") {
      delete nextModules.upi_qr_image;
    } else if (business.settings?.upi_qr_image) {
      nextModules.upi_qr_image = business.settings.upi_qr_image;
    }

    if (data.customReceiptNote !== undefined) {
      if (data.customReceiptNote.trim()) {
        nextModules.custom_receipt_note = data.customReceiptNote.trim();
      } else {
        delete nextModules.custom_receipt_note;
      }
    } else if (typeof existingModules.custom_receipt_note === "string") {
      nextModules.custom_receipt_note = existingModules.custom_receipt_note;
    }
    settingsPatch.enabled_modules = nextModules;
  }

  if (Object.keys(settingsPatch).length > 0) {
    const { error: settingsErr } = await supabase
      .from("business_settings")
      .upsert({
        business_id: business.id,
        ...settingsPatch,
      });

    if (settingsErr) {
      return NextResponse.json(
        { error: settingsErr.message || "Failed to update business settings." },
        { status: 500 }
      );
    }
  }

  try {
    const admin = createAdminClient();
    await admin.from("audit_logs").insert({
      actor_user_id: ctx.userId,
      business_id: business.id,
      action: "business.updated",
      entity_type: "business",
      entity_id: business.id,
      metadata: { updated_fields: Object.keys(data) },
    });
  } catch {
    // Non-blocking audit log fallback if service key unavailable
  }

  return NextResponse.json({ ok: true });
}

export async function PUT(request: Request) {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasRequiredRole(ctx.roles, "business_owner")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const business = ctx.ownedBusinesses[0];
  if (!business) {
    return NextResponse.json({ error: "Business not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = updateBusinessUpiSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid UPI ID." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const nextModules: Record<string, unknown> = {
    ...(business.settings?.enabled_modules ?? {}),
    upi_id: parsed.data.upiId,
  };
  if (business.settings?.upi_qr_image) {
    nextModules.upi_qr_image = business.settings.upi_qr_image;
  }

  const { error } = await supabase.from("business_settings").upsert({
    business_id: business.id,
    enabled_modules: nextModules,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Failed to save UPI ID." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, upiId: parsed.data.upiId });
}
