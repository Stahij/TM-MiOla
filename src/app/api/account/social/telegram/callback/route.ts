import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { prisma } from "@/lib/prisma";
import { getCustomerSession, createCustomerSession } from "@/lib/customer-session";
import { getOrCreateCart } from "@/lib/cart";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TELEGRAM_ISSUER = "https://oauth.telegram.org";
const TELEGRAM_JWKS = createRemoteJWKSet(new URL("https://oauth.telegram.org/.well-known/jwks.json"));

function accountUrl(path: string) {
  const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return new URL(path, site);
}

function clearFlowCookies(response: NextResponse, jar: Awaited<ReturnType<typeof cookies>>) {
  for (const name of ["miola_tg_state", "miola_tg_nonce", "miola_tg_verifier"]) {
    jar.delete(name);
  }
  return response;
}

export async function GET(request: Request) {
  const jar = await cookies();
  const current = await getCustomerSession();
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const returnedState = url.searchParams.get("state");
  const expectedState = jar.get("miola_tg_state")?.value;
  const nonce = jar.get("miola_tg_nonce")?.value;
  const verifier = jar.get("miola_tg_verifier")?.value;

  const fail = (reason: string) => clearFlowCookies(
    NextResponse.redirect(accountUrl("/account?social=" + encodeURIComponent(reason))),
    jar,
  );

  if (url.searchParams.has("error") || !code || !returnedState || !expectedState
      || returnedState !== expectedState || !nonce || !verifier) {
    return fail("failed");
  }

  const clientId = process.env.TELEGRAM_CLIENT_ID;
  const clientSecret = process.env.TELEGRAM_CLIENT_SECRET;
  const redirectUri = process.env.TELEGRAM_REDIRECT_URI
    || (process.env.NEXT_PUBLIC_SITE_URL
      ? new URL("/api/account/social/telegram/callback", process.env.NEXT_PUBLIC_SITE_URL).toString()
      : "");
  if (!clientId || !clientSecret || !redirectUri) return fail("unavailable");

  try {
    const tokenResponse = await fetch("https://oauth.telegram.org/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: "Basic " + Buffer.from(clientId + ":" + clientSecret).toString("base64"),
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: clientId,
        code_verifier: verifier,
      }),
      cache: "no-store",
    });
    if (!tokenResponse.ok) return fail("failed");
    const tokens = await tokenResponse.json() as { id_token?: string };
    if (!tokens.id_token) return fail("failed");

    const verified = await jwtVerify(tokens.id_token, TELEGRAM_JWKS, {
      issuer: TELEGRAM_ISSUER,
      audience: clientId,
      algorithms: ["RS256"],
    });
    const claims = verified.payload;
    if (typeof claims.sub !== "string" || !claims.sub || claims.nonce !== nonce) {
      return fail("failed");
    }

    const providerUserId = claims.sub;
    const displayName = typeof claims.name === "string" ? claims.name.slice(0, 100) : null;
    const username = typeof claims.preferred_username === "string"
      ? claims.preferred_username.slice(0, 64)
      : null;
    const avatarUrl = typeof claims.picture === "string" && /^https:\/\//i.test(claims.picture)
      ? claims.picture.slice(0, 1000)
      : null;

    const existing = await prisma.customerSocialIdentity.findUnique({
      where: { provider_providerUserId: { provider: "TELEGRAM", providerUserId } },
      include: { customer: { select: { id: true, role: true, status: true } } },
    });

    if (current) {
      if (current.role !== "CUSTOMER") return fail("forbidden");
      if (existing && existing.customerId !== current.customerId) return fail("already-linked");
      await prisma.customerSocialIdentity.upsert({
        where: { provider_providerUserId: { provider: "TELEGRAM", providerUserId } },
        create: {
          customerId: current.customerId,
          provider: "TELEGRAM",
          providerUserId,
          displayName,
          username,
          avatarUrl,
        },
        update: { displayName, username, avatarUrl },
      });
      return clearFlowCookies(NextResponse.redirect(accountUrl("/account?social=linked")), jar);
    }

    if (!existing || existing.customer.role !== "CUSTOMER" || existing.customer.status !== "ACTIVE") {
      return fail("link-required");
    }

    await createCustomerSession(existing.customer.id);
    await getOrCreateCart(existing.customer.id);
    return clearFlowCookies(NextResponse.redirect(accountUrl("/account?social=signed-in")), jar);
  } catch {
    return fail("failed");
  }
}
