import test from "node:test";
import assert from "node:assert/strict";
import { resolveStaffAuthPolicy } from "./staff-auth-policy";

const secureDefaults = { requireLogin: true, requirePin: true, requireTotp: true };

test("uses global defaults when no staff overrides exist", () => {
  assert.deepEqual(resolveStaffAuthPolicy(secureDefaults, {}, false), {
    ...secureDefaults,
    warnings: [],
  });
});

test("allows PIN-only authentication for ordinary staff when explicitly configured", () => {
  const result = resolveStaffAuthPolicy(
    { requireLogin: true, requirePin: true, requireTotp: true },
    { requireTotpOverride: false },
    false,
  );
  assert.equal(result.requireLogin, true);
  assert.equal(result.requirePin, true);
  assert.equal(result.requireTotp, false);
});

test("allows TOTP as the sole factor after the account login", () => {
  const result = resolveStaffAuthPolicy(
    secureDefaults,
    { requirePinOverride: false },
    false,
  );
  assert.equal(result.requireLogin, true);
  assert.equal(result.requirePin, false);
  assert.equal(result.requireTotp, true);
});

test("rejects login-only policy by restoring the PIN factor", () => {
  const result = resolveStaffAuthPolicy(
    secureDefaults,
    { requirePinOverride: false, requireTotpOverride: false },
    false,
  );
  assert.equal(result.requirePin, true);
  assert.equal(result.requireTotp, false);
  assert.equal(result.warnings.length, 1);
});

test("never permits disabling the login account locator", () => {
  const result = resolveStaffAuthPolicy(
    { ...secureDefaults, requireLogin: false },
    { requireLoginOverride: false },
    false,
  );
  assert.equal(result.requireLogin, true);
  assert.equal(result.warnings.length, 1);
});

test("forces PIN and TOTP for super administrators", () => {
  const result = resolveStaffAuthPolicy(
    { requireLogin: true, requirePin: false, requireTotp: false },
    { requirePinOverride: false, requireTotpOverride: false },
    true,
  );
  assert.deepEqual(result, {
    requireLogin: true,
    requirePin: true,
    requireTotp: true,
    warnings: ["Для суперадминистратора PIN и Яндекс Ключ обязательны и не отключаются."],
  });
});
