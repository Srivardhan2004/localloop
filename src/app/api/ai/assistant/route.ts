import { NextResponse } from "next/server";
import { answerBusinessQuestionDeterministic, QUICK_ASSISTANT_PROMPTS } from "@/lib/ai/assistant";
import { loadGroundedBusinessContext } from "@/lib/ai/business-context";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { askAssistantSchema } from "@/lib/validators/phase12";

async function getAssistantActor() {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    return { ok: false as const, status: 401, error: "Unauthorized" };
  }

  if (hasRequiredRole(ctx.roles, "business_owner")) {
    const biz = ctx.ownedBusinesses[0];
    if (!biz) {
      return { ok: false as const, status: 404, error: "Business not found." };
    }
    return {
      ok: true as const,
      userId: ctx.userId,
      businessId: biz.id,
      businessName: biz.name,
      categorySlug: biz.category_slug,
    };
  }

  if (hasRequiredRole(ctx.roles, "business_employee")) {
    const emp = ctx.employeeAssignments.find((a) => a.status === "active");
    if (!emp || !emp.permissions?.can_view_reports) {
      return {
        ok: false as const,
        status: 403,
        error: "Only owners or staff with reports permission can use the AI Business Assistant.",
      };
    }
    return {
      ok: true as const,
      userId: ctx.userId,
      businessId: emp.business_id,
      businessName: emp.business_name,
      categorySlug: emp.category_slug,
    };
  }

  return { ok: false as const, status: 403, error: "Forbidden" };
}

export async function GET() {
  const actor = await getAssistantActor();
  if (!actor.ok) {
    return NextResponse.json({ error: actor.error }, { status: actor.status });
  }

  const admin = createAdminClient();
  let history: Array<{
    id: string;
    question: string;
    intent: string;
    answer: string;
    engine_mode: string;
    created_at: string;
  }> = [];

  try {
    const { data } = await admin
      .from("ai_assistant_queries")
      .select("id, question, intent, answer, engine_mode, created_at")
      .eq("business_id", actor.businessId)
      .order("created_at", { ascending: false })
      .limit(20);
    history = data ?? [];
  } catch {
    history = [];
  }

  return NextResponse.json({
    businessName: actor.businessName,
    prompts: QUICK_ASSISTANT_PROMPTS,
    llmConfigured: Boolean(process.env.GEMINI_API_KEY),
    history,
  });
}

export async function POST(request: Request) {
  const actor = await getAssistantActor();
  if (!actor.ok) {
    return NextResponse.json({ error: actor.error }, { status: actor.status });
  }

  const rl = checkRateLimit(`ai:${actor.userId}`, 30, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `AI query limit reached. Please retry in ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = askAssistantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid question." },
      { status: 400 }
    );
  }

  const { question } = parsed.data;
  const admin = createAdminClient();
  const groundedCtx = await loadGroundedBusinessContext({
    businessId: actor.businessId,
    businessName: actor.businessName,
    categorySlug: actor.categorySlug,
  });

  const reply = answerBusinessQuestionDeterministic(question, groundedCtx);
  let engineMode: "grounded_sql" | "gemini_grounded" = "grounded_sql";

  // Optional Gemini enhancement strictly grounded in reply.factsUsed
  if (process.env.GEMINI_API_KEY) {
    try {
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `You are LocalLoop AI Business Assistant for "${actor.businessName}". Answer the user's question concisely in plain, beginner-friendly English using ONLY the verified database facts below. Do NOT invent any number, product, or customer. Never suggest selling expired items or messaging unconsented customers.\n\nQuestion: ${question}\nVerified Answer Summary: ${reply.answer}\nVerified Facts JSON: ${JSON.stringify(reply.factsUsed)}`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (geminiRes.ok) {
        const gJson = (await geminiRes.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const text = gJson.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) {
          reply.answer = text;
          engineMode = "gemini_grounded";
        }
      }
    } catch {
      // Keep deterministic grounded answer cleanly
    }
  }

  try {
    await admin.from("ai_assistant_queries").insert({
      business_id: actor.businessId,
      user_id: actor.userId,
      question,
      intent: reply.intent,
      answer: reply.answer,
      grounded_facts: reply.factsUsed,
      engine_mode: engineMode,
    });
  } catch {
    // Non-blocking if Phase 12 SQL migration has not been applied yet
  }

  return NextResponse.json({ reply, engineMode });
}
