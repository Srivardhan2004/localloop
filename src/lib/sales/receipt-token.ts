import crypto from "node:crypto";

function getReceiptSigningSecret(): string {
  return (
    process.env.RECEIPT_TOKEN_SECRET?.trim() ||
    process.env.LOYALTY_QR_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "localloop-receipt-dev-secret"
  );
}

/**
 * Generates an unguessable 24-character HMAC token tied to a specific sale UUID
 * so customers can view their digital receipt link from SMS/WhatsApp safely.
 */
export function signReceiptToken(saleId: string): string {
  return crypto
    .createHmac("sha256", getReceiptSigningSecret())
    .update(`receipt:${saleId}`)
    .digest("hex")
    .slice(0, 24);
}

/** Constant-time verification of a receipt URL token. */
export function verifyReceiptToken(saleId: string, token: string): boolean {
  const clean = token.trim();
  if (!clean) return false;
  const expected = signReceiptToken(saleId);
  if (clean.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(clean, "utf8"),
      Buffer.from(expected, "utf8")
    );
  } catch {
    return false;
  }
}

export function buildReceiptUrl(params: {
  origin: string;
  saleId: string;
}): string {
  const base = params.origin.replace(/\/+$/, "");
  const token = signReceiptToken(params.saleId);
  return `${base}/receipt/${params.saleId}?t=${token}`;
}

export function resolvePublicOrigin(request?: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (request) {
    const host =
      request.headers.get("x-forwarded-host") || request.headers.get("host");
    const proto = request.headers.get("x-forwarded-proto") || "https";
    if (host) {
      return `${proto}://${host}`;
    }
  }
  return "https://localloop-two-red.vercel.app";
}
