/**
 * Normalizes Indian mobile numbers into E.164 format (+91XXXXXXXXXX) to prevent
 * duplicate customer or vendor records across formatting variations.
 */
export function normalizeIndianPhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-().]/g, "");

  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }

  if (/^0[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned.slice(1)}`;
  }

  if (/^91[6-9]\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }

  if (/^\+91[6-9]\d{9}$/.test(cleaned)) {
    return cleaned;
  }

  return null;
}

/** Formats a business name into a URL-safe unique-ready slug prefix. */
export function slugifyBusinessName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return base || "local-business";
}
