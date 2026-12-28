import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUserContext } from "@/lib/auth/rbac";
import { hasRequiredRole } from "@/lib/auth/roles";
import { dispatchVendorWhatsAppInvoice } from "@/lib/whatsapp/dispatch-invoice";
import { sendInvoiceRequestSchema } from "@/lib/whatsapp/multi-tenant";

function isAuthorizedServerCaller(request: Request): boolean {
  const secret = (
    process.env.WHATSAPP_BRIDGE_SECRET ||
    process.env.INTERNAL_API_SECRET ||
    ""
  ).trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ")
    ? auth.slice(7).trim()
    : (request.headers.get("x-api-key") ?? "").trim();
  if (!token || token.length !== secret.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(token, "utf8"),
    Buffer.from(secret, "utf8")
  );
}

export async function POST(request: Request) {
  const isServer = isAuthorizedServerCaller(request);
  const ctx = isServer ? null : await getCurrentUserContext();

  if (!isServer && !ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = sendInvoiceRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid send-invoice request." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (!isServer && ctx) {
    const isAdmin = hasRequiredRole(ctx.roles, "super_admin");
    const ownsVendor = ctx.ownedBusinesses.some((b) => b.id === d.vendorId);
    const staffOfVendor = ctx.employeeAssignments.some(
      (e) => e.business_id === d.vendorId && e.status === "active"
    );
    if (!isAdmin && !ownsVendor && !staffOfVendor) {
      return NextResponse.json(
        { error: "Forbidden: vendor session isolation mismatch." },
        { status: 403 }
      );
    }
  }

  const messageText =
    d.summaryText ||
    `Invoice ${d.billId} for ${d.customer.name}: View your receipt at ${d.invoiceUrl}`;

  const result = await dispatchVendorWhatsAppInvoice({
    vendorId: d.vendorId,
    billId: d.billId,
    customerName: d.customer.name,
    customerPhoneE164: d.customer.phone,
    invoiceUrl: d.invoiceUrl,
    messageText,
    consentGranted: d.consentGranted,
    forceResend: d.forceResend,
    allowPlatformFallback: true,
  });

  return NextResponse.json(
    {
      ok: result.sent,
      vendorId: d.vendorId,
      billId: d.billId,
      status: result.status,
      modeUsed: result.modeUsed,
      deduplicated: Boolean(result.deduplicated),
      note: result.note,
    },
    { status: result.sent ? 200 : 503 }
  );
}
