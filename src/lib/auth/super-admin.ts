export const EXCLUSIVE_SUPER_ADMIN_EMAIL =
  "srivardhandyavanapelli4@gmail.com";
export const EXCLUSIVE_SUPER_ADMIN_PHONE = "+918919655002";
export const EXCLUSIVE_SUPER_ADMIN_NAME = "Dyavanapelli Srivardhan Simha";

/**
 * Enforces that only the designated platform owner account
 * (Srivardhandyavanapelli4@gmail.com / +918919655002 / Dyavanapelli Srivardhan Simha)
 * can ever hold or exercise the super_admin role (and direct access to all 3 portals).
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
