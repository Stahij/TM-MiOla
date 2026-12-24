import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCustomerSession } from "@/lib/customer-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/api/account/social/telegram",
  maxAge: 600,
};

function callbackUrl() {
  const configured = process.env.TELEGRAM_REDIRECT_URI;
  if (configured) return configured;
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!site) throw new Error("NEXT_PUBLIC_SITE_URL is required");
  return new URL("/api/account/social/telegram/callback", site).toString();
}

export async function GET() {
  const clientId = process.env.TELEGRAM_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(new URL("/account?social=unavailable", process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"));
  }

  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const jar = await cookies();
  jar.set("miola_tg_state", state, COOKIE_OPTIONS);
  jar.set("miola_tg_nonce", nonce, COOKIE_OPTIONS);
  jar.set("miola_tg_verifier", verifier, COOKIE_OPTIONS);

  const url = new URL("https://oauth.telegram.org/auth");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl(),
    response_type: "code",
    scope: "openid profile",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();

  // The callback uses the existing customer session to link a new identity;
  // otherwise it signs in only an identity that was linked previously.
  await getCustomerSession();
  return NextResponse.redirect(url);
}
