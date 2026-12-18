const UPI_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;
const QR_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

export function isValidUpiId(value: string): boolean {
  return UPI_REGEX.test(value.trim());
}

export function isValidQrImageDataUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > 450_000) return false;
  return QR_DATA_URL_REGEX.test(trimmed);
}

export function buildUpiPaymentUri(params: {
  upiId: string;
  businessName: string;
  amount: number;
  note?: string;
}): string {
  const pa = params.upiId.trim();
  const pn = params.businessName.trim() || "LocalLoop Merchant";
  const am = Math.max(0, Number(params.amount) || 0).toFixed(2);
  const tn = (params.note ?? `Bill payment to ${pn}`).trim();

  const qs = new URLSearchParams({
    pa,
    pn,
    am,
    cu: "INR",
    tn,
  });

  return `upi://pay?${qs.toString()}`;
}
