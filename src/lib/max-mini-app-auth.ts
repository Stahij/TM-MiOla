import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const MAX_INIT_DATA_MAX_AGE_SECONDS = 300;
export const MAX_INIT_DATA_FUTURE_TOLERANCE_SECONDS = 30;

export type ValidatedMaxInitData = {
  providerUserId: string;
  displayName: string | null;
  username: string | null;
  avatarUrl: string | null;
  authDate: number;
  payloadHash: string;
  startParam: string | null;
};

export function validateMaxInitData(
  initData: string,
  botToken: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): ValidatedMaxInitData | null {
  if (!botToken || !initData || initData.length > 8192) return null;

  const params = new URLSearchParams(initData);
  const entries = [...params.entries()];
  if (entries.length < 3) return null;

  const seen = new Set<string>();
  for (const [key] of entries) {
    if (!key || seen.has(key)) return null;
    seen.add(key);
  }

  const hashes = params.getAll("hash");
  if (hashes.length !== 1 || !/^[a-f0-9]{64}$/i.test(hashes[0])) return null;
  const receivedHash = Buffer.from(hashes[0], "hex");
  params.delete("hash");

  const authDateRaw = params.get("auth_date");
  if (!authDateRaw || !/^\d{1,12}$/.test(authDateRaw)) return null;
  const authDate = Number(authDateRaw);
  if (!Number.isSafeInteger(authDate)
    || nowSeconds - authDate > MAX_INIT_DATA_MAX_AGE_SECONDS
    || authDate - nowSeconds > MAX_INIT_DATA_FUTURE_TOLERANCE_SECONDS) return null;

  const userRaw = params.get("user");
  if (!userRaw || userRaw.length > 2048) return null;
  let user: unknown;
  try {
    user = JSON.parse(userRaw);
  } catch {
    return null;
  }
  if (!user || typeof user !== "object" || !("id" in user)) return null;
  const userRecord = user as Record<string, unknown>;
  const providerUserId = String(userRecord.id ?? "");
  if (!/^\d{1,32}$/.test(providerUserId)) return null;

  const launchParams = [...params.entries()]
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = createHmac("sha256", "WebAppData").update(botToken, "utf8").digest();
  const calculatedHash = createHmac("sha256", secretKey).update(launchParams, "utf8").digest();
  if (receivedHash.length !== calculatedHash.length || !timingSafeEqual(receivedHash, calculatedHash)) {
    return null;
  }

  const firstName = typeof userRecord.first_name === "string" ? userRecord.first_name.trim() : "";
  const lastName = typeof userRecord.last_name === "string" ? userRecord.last_name.trim() : "";
  const displayName = [firstName, lastName].filter(Boolean).join(" ").slice(0, 100) || null;
  const username = typeof userRecord.username === "string" ? userRecord.username.slice(0, 64) : null;
  const avatarUrl = typeof userRecord.photo_url === "string" && /^https:\/\//i.test(userRecord.photo_url)
    ? userRecord.photo_url.slice(0, 1000)
    : null;

  return {
    providerUserId,
    displayName,
    username,
    avatarUrl,
    authDate,
    payloadHash: createHash("sha256").update(initData, "utf8").digest("hex"),
    startParam: params.get("start_param"),
  };
}
