export type AuthPolicyFlags = {
  requireLogin: boolean;
  requirePin: boolean;
  requireTotp: boolean;
};

export type StaffPolicyOverrides = {
  requireLoginOverride?: boolean | null;
  requirePinOverride?: boolean | null;
  requireTotpOverride?: boolean | null;
};

export type ResolvedStaffPolicy = AuthPolicyFlags & {
  warnings: string[];
};

/**
 * Login is the account locator, not an authentication factor. It therefore
 * cannot be disabled until a separate, privacy-safe account discovery method
 * exists. At least one actual factor (PIN or TOTP) is always required.
 */
export function resolveStaffAuthPolicy(
  defaults: AuthPolicyFlags,
  overrides: StaffPolicyOverrides,
  isSuperAdmin: boolean,
): ResolvedStaffPolicy {
  const warnings: string[] = [];
  const requestedLogin = overrides.requireLoginOverride ?? defaults.requireLogin;
  const requireLogin = true;
  if (!requestedLogin) {
    warnings.push("Этап логина нельзя отключить: он однозначно определяет учётную запись.");
  }

  let requirePin = overrides.requirePinOverride ?? defaults.requirePin;
  let requireTotp = overrides.requireTotpOverride ?? defaults.requireTotp;

  if (isSuperAdmin) {
    if (!requirePin || !requireTotp) {
      warnings.push("Для суперадминистратора PIN и Яндекс Ключ обязательны и не отключаются.");
    }
    requirePin = true;
    requireTotp = true;
  } else if (!requirePin && !requireTotp) {
    warnings.push("Нельзя оставить вход только по логину. PIN восстановлен как обязательный фактор.");
    requirePin = true;
  }

  return { requireLogin, requirePin, requireTotp, warnings };
}
