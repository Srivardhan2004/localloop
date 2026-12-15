import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getSupabasePublicEnv,
  getSupabaseServiceRoleEnv,
} from "@/lib/supabase/env";

export async function GET() {
  const pub = getSupabasePublicEnv();
  const svc = getSupabaseServiceRoleEnv();

  if (!pub.isConfigured) {
    return NextResponse.json(
      {
        ok: false,
        supabaseConfigured: false,
        serviceRoleConfigured: svc.isConfigured,
        databaseReady: false,
        message:
          "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local.",
      },
      { status: 503 }
    );
  }

  try {
    const supabase = await createClient();
    const { count, error } = await supabase
      .from("business_categories")
      .select("id", { count: "exact" })
      .limit(1);

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          supabaseConfigured: true,
          serviceRoleConfigured: svc.isConfigured,
          databaseReady: false,
          message:
            "Connected to Supabase, but Phase 1 tables are missing or inaccessible. Run supabase/migrations/0001_phase1_core_auth_rbac.sql first.",
          detail: error.message,
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      supabaseConfigured: true,
      serviceRoleConfigured: svc.isConfigured,
      databaseReady: true,
      categoryCount: count ?? 0,
      integrations: {
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        razorpayConfigured: Boolean(
          process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
        ),
        whatsappConfigured: Boolean(
          process.env.WHATSAPP_ACCESS_TOKEN &&
            process.env.WHATSAPP_PHONE_NUMBER_ID
        ),
        paidCheckoutEnabled: process.env.ALLOW_PAID_CHECKOUT === "true",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown health error";
    return NextResponse.json(
      {
        ok: false,
        supabaseConfigured: true,
        serviceRoleConfigured: svc.isConfigured,
        databaseReady: false,
        message,
      },
      { status: 500 }
    );
  }
}
