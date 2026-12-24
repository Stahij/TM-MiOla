import test from "node:test";
import assert from "node:assert/strict";
import {
  createPasswordResetToken,
  hashPasswordResetToken,
  passwordResetThrottleKey,
  PASSWORD_RESET_TTL_MS,
} from "./customer-password-reset";

test("password reset tokens are random url-safe secrets and only hashes are persisted", () => {
  const first = createPasswordResetToken();
  const second = createPasswordResetToken();
  assert.match(first, /^[A-Za-z0-9_-]{40,}$/);
  assert.notEqual(first, second);
  assert.equal(hashPasswordResetToken(first).length, 64);
  assert.notEqual(hashPasswordResetToken(first), first);
});

test("password reset throttle key normalizes email and separates IP addresses", () => {
  assert.equal(passwordResetThrottleKey("USER@example.com", "127.0.0.1"), passwordResetThrottleKey("user@example.com", "127.0.0.1"));
  assert.notEqual(passwordResetThrottleKey("user@example.com", "127.0.0.1"), passwordResetThrottleKey("user@example.com", "127.0.0.2"));
});

test("password reset token lifetime is thirty minutes", () => {
  assert.equal(PASSWORD_RESET_TTL_MS, 30 * 60 * 1000);
});
