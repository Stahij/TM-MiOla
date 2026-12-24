import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/api/account/social/vk",
  maxAge: 600,
};

function callbackUrl() {
  const configured = process.env.VK_ID_REDIRECT_URI;
  if (configured) return configured;
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!site) throw new Error("NEXT_PUBLIC_SITE_URL is required");
  return new URL("/api/account/social/vk/callback", site).toString();
}

export async function GET() {
  const clientId = process.env.VK_ID_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(new URL("/account?social=vk-unavailable", process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"));
  }

  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const jar = await cookies();
  jar.set("miola_vk_state", state, COOKIE_OPTIONS);
  jar.set("miola_vk_verifier", verifier, COOKIE_OPTIONS);

  const url = new URL("https://id.vk.ru/authorize");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: callbackUrl(),
    state,
    code_challenge: challenge,
    code_challenge_method: "s256",
    scope: "email",
  }).toString();

  return NextResponse.redirect(url);
}
