import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { validateMaxInitData, MAX_INIT_DATA_MAX_AGE_SECONDS } from "./max-mini-app-auth";

function signedInitData(botToken: string, userId = 123456, authDate = 1_800_000_000, startParam?: string) {
  const values = [
    ["auth_date", String(authDate)],
    ["query_id", "query-test-123"],
    ["user", JSON.stringify({ id: userId, first_name: "Miola", last_name: "Buyer", username: "buyer" })],
    ...(startParam ? [["start_param", startParam] as const] : []),
  ];
  const launchParams = [...values].sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`).join("\n");
  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = createHmac("sha256", secretKey).update(launchParams).digest("hex");
  return [...values.map(([key, value]) => `${key}=${encodeURIComponent(value)}`), `hash=${hash}`].join("&");
}

test("validates MAX signed initData and returns a stable identity", () => {
  const now = 1_800_000_000;
  const result = validateMaxInitData(signedInitData("secret-token", 123456, now), "secret-token", now);
  assert.equal(result?.providerUserId, "123456");
  assert.equal(result?.displayName, "Miola Buyer");
  assert.equal(result?.username, "buyer");
  assert.equal(result?.payloadHash.length, 64);
});

test("rejects tampering, wrong bot token and duplicate parameters", () => {
  const raw = signedInitData("secret-token");
  assert.equal(validateMaxInitData(raw.replace("query-test-123", "tampered"), "secret-token", 1_800_000_000), null);
  assert.equal(validateMaxInitData(raw, "wrong-token", 1_800_000_000), null);
  assert.equal(validateMaxInitData(raw + "&auth_date=1800000000", "secret-token", 1_800_000_000), null);
});

test("rejects expired and future-dated initData", () => {
  const now = 1_800_000_000;
  assert.equal(validateMaxInitData(signedInitData("secret-token", 123456, now - MAX_INIT_DATA_MAX_AGE_SECONDS - 1), "secret-token", now), null);
  assert.equal(validateMaxInitData(signedInitData("secret-token", 123456, now + 31), "secret-token", now), null);
});

test("rejects malformed users and malformed signatures", () => {
  assert.equal(validateMaxInitData("auth_date=1800000000&user=bad&hash=" + "0".repeat(64), "secret-token", 1_800_000_000), null);
  assert.equal(validateMaxInitData("auth_date=1800000000&user=%7B%7D&hash=" + "0".repeat(64), "secret-token", 1_800_000_000), null);
});


test("extracts signed MAX start_param for one-time account pairing", () => {
  const now = 1_800_000_000;
  const result = validateMaxInitData(signedInitData("secret-token", 123456, now, "pairing_token-123"), "secret-token", now);
  assert.equal(result?.startParam, "pairing_token-123");
});
