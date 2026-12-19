export const EXCLUSIVE_SUPER_ADMIN_EMAIL =
  "srivardhandyavanpelli4@gmail.com";
export const EXCLUSIVE_SUPER_ADMIN_PHONE = "+918919655002";

/**
 * Enforces that only the designated platform owner account
 * (Srivardhandyavanpelli4@gmail.com / +918919655002) can ever hold or
 * exercise the super_admin role.
 */
export function isAuthorizedSuperAdminIdentity(
  email: string | null | undefined,
  phoneE164: string | null | undefined
): boolean {
  const normalizedEmail = (email ?? "").trim().toLowerCase();
  const normalizedPhone = (phoneE164 ?? "").trim();
  return (
    normalizedEmail === EXCLUSIVE_SUPER_ADMIN_EMAIL &&
    normalizedPhone === EXCLUSIVE_SUPER_ADMIN_PHONE
  );
}
