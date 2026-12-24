import test from "node:test";
import assert from "node:assert/strict";
import { decryptTotpSecret, encryptTotpSecret, verifyTotp } from "./staff-auth-crypto";

test("verifies RFC 6238 SHA-1 six-digit test vector", () => {
  const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  assert.equal(verifyTotp(secret, "287082", 59_000), 1);
});

test("rejects malformed and incorrect TOTP codes", () => {
  const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
  assert.equal(verifyTotp(secret, "12345", 59_000), null);
  assert.equal(verifyTotp(secret, "000000", 59_000), null);
});

test("encrypts and decrypts TOTP secrets with authenticated encryption", () => {
  const previous = process.env.STAFF_TOTP_ENCRYPTION_KEY;
  process.env.STAFF_TOTP_ENCRYPTION_KEY = "0123456789abcdef".repeat(4);
  try {
    const secret = "JBSWY3DPEHPK3PXP";
    const encrypted = encryptTotpSecret(secret);
    assert.notEqual(encrypted, secret);
    assert.equal(decryptTotpSecret(encrypted), secret);
    const [iv, tag, ciphertext] = encrypted.split(".");
    const tampered = [iv, tag, ciphertext.slice(0, -2) + "00"].join(".");
    assert.throws(() => decryptTotpSecret(tampered));
  } finally {
    if (previous === undefined) delete process.env.STAFF_TOTP_ENCRYPTION_KEY;
    else process.env.STAFF_TOTP_ENCRYPTION_KEY = previous;
  }
});
