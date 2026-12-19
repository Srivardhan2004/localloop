import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { isAuthorizedSuperAdminIdentity } from "@/lib/auth/super-admin";
import { ACTIVE_BUSINESS_COOKIE } from "@/lib/billing/owner-quota";

const switchBusinessSchema = z.object({
  businessId: z.string().uuid("Invalid business ID."),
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

  const parsed = switchBusinessSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid business ID." },
      { status: 400 }
    );
  }

  const isSuperAdmin = isAuthorizedSuperAdminIdentity(ctx.email, ctx.phoneE164);
  const ownsTarget = ctx.ownedBusinesses.some(
    (b) => b.id === parsed.data.businessId
  );

  if (!isSuperAdmin && !ownsTarget) {
    return NextResponse.json(
      { error: "You do not have owner access to this business." },
      { status: 403 }
    );
  }

  const res = NextResponse.json({
    ok: true,
    activeBusinessId: parsed.data.businessId,
  });

  res.cookies.set(ACTIVE_BUSINESS_COOKIE, parsed.data.businessId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  return res;
}
