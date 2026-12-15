import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSupabasePublicEnv } from "@/lib/supabase/env";

export async function GET() {
  const { isConfigured } = getSupabasePublicEnv();
  if (!isConfigured) {
    return NextResponse.json(
      { error: "Supabase is not configured yet." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("business_categories")
    .select("id, slug, name, group_name, description")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (error) {
    return NextResponse.json(
      { error: "Failed to load business categories.", detail: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ categories: data ?? [] });
}
