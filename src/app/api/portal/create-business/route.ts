import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { slugifyBusinessName } from "@/lib/auth/phone";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { createAdminClient } from "@/lib/supabase/admin";

const createPortalBusinessSchema = z.object({
  businessName: z.string().trim().min(2, "Business name must be at least 2 characters.").max(120),
  categorySlug: z.string().trim().min(2),
  city: z.string().trim().min(2, "City is required.").max(80),
  address: z.string().trim().max(250).optional().default(""),
});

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

  const parsed = createPortalBusinessSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid business details." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: catRow } = await admin
    .from("business_categories")
    .select("id, default_modules")
    .eq("slug", parsed.data.categorySlug)
    .eq("is_active", true)
    .maybeSingle();

  if (!catRow) {
    return NextResponse.json(
      { error: "Selected business category is invalid." },
      { status: 400 }
    );
  }

  const uniqueSuffix = crypto.randomBytes(3).toString("hex");
  const slug = `${slugifyBusinessName(parsed.data.businessName)}-${uniqueSuffix}`;

  const { data: businessRow, error: bizErr } = await admin
    .from("businesses")
    .insert({
      owner_id: ctx.userId,
      category_id: catRow.id,
      name: parsed.data.businessName,
      slug,
      phone_e164: ctx.phoneE164 ?? "+910000000000",
      email: ctx.email,
      city: parsed.data.city,
      address: parsed.data.address || null,
      branch_count: 1,
      approval_status: "pending",
      pilot_mode: false,
    })
    .select("id, slug, name")
    .single();

  if (bizErr || !businessRow) {
    return NextResponse.json(
      { error: bizErr?.message ?? "Failed to create business profile." },
      { status: 500 }
    );
  }

  await Promise.all([
    admin.from("user_roles").upsert(
      { user_id: ctx.userId, role: "business_owner" },
      { onConflict: "user_id,role" }
    ),
    admin.from("business_branches").insert({
      business_id: businessRow.id,
      name: "Main Branch",
      address: parsed.data.address || parsed.data.city,
      phone_e164: ctx.phoneE164 ?? "+910000000000",
      is_primary: true,
    }),
    admin.from("business_settings").insert({
      business_id: businessRow.id,
      currency: "INR",
      tax_enabled: false,
      loyalty_enabled: true,
      enabled_modules: catRow.default_modules ?? {},
    }),
  ]);

  return NextResponse.json({ ok: true, business: businessRow }, { status: 201 });
}
