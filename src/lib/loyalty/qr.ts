import crypto from "node:crypto";

function getQrSigningSecret(): string {
  return (
    process.env.LOYALTY_QR_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    "localloop-dev-qr-secret"
  );
}

/**
 * Signs a loyalty card code + business ID using HMAC-SHA256 so QR tokens
 * cannot be forged or transferred across businesses.
 */
export function signLoyaltyQrToken(
  cardCode: string,
  businessId: string,
  secret = getQrSigningSecret()
): string {
  const payload = `${cardCode}.${businessId}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex")
    .slice(0, 24);
  return `LLQR1.${payload}.${sig}`;
}

export function verifyLoyaltyQrInput(
  rawInput: string,
  expectedBusinessId: string,
  secret = getQrSigningSecret()
):
  | { ok: true; cardCode: string; verifiedSignature: boolean }
  | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: "Scan a QR token or enter a card code." };
  }

  if (trimmed.startsWith("LLQR1.")) {
    const parts = trimmed.split(".");
    if (parts.length !== 4) {
      return { ok: false, error: "Malformed QR token." };
    }
    const [, cardCode, businessId, providedSig] = parts;
    if (businessId !== expectedBusinessId) {
      return {
        ok: false,
        error: "This loyalty QR belongs to a different business.",
      };
    }

    const expectedToken = signLoyaltyQrToken(cardCode, businessId, secret);
    const expectedSig = expectedToken.split(".")[3] ?? "";

    const a = Buffer.from(providedSig, "utf8");
    const b = Buffer.from(expectedSig, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, error: "Invalid or tampered QR signature." };
    }

    return { ok: true, cardCode, verifiedSignature: true };
  }

  // Fallback for manual LC-... card code entry
  const upper = trimmed.toUpperCase();
  if (!/^LC-[A-Z0-9]{6,16}$/.test(upper)) {
    return {
      ok: false,
      error: "Enter a valid card code (e.g. LC-A1B2C3D4) or scan a LocalLoop QR.",
    };
  }

  return { ok: true, cardCode: upper, verifiedSignature: false };
}
