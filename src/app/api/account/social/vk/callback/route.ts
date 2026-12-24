import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getCustomerSession, createCustomerSession } from "@/lib/customer-session";
import { getOrCreateCart } from "@/lib/cart";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function accountUrl(path: string) {
  const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return new URL(path, site);
}

function clearFlowCookies(response: NextResponse, jar: Awaited<ReturnType<typeof cookies>>) {
  jar.delete("miola_vk_state");
  jar.delete("miola_vk_verifier");
  return response;
}

export async function GET(request: Request) {
  const jar = await cookies();
  const current = await getCustomerSession();
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const deviceId = url.searchParams.get("device_id");
  const returnedState = url.searchParams.get("state");
  const expectedState = jar.get("miola_vk_state")?.value;
  const verifier = jar.get("miola_vk_verifier")?.value;

  const fail = (reason: string) => clearFlowCookies(
    NextResponse.redirect(accountUrl("/account?social=" + encodeURIComponent(reason))),
    jar,
  );

  if (url.searchParams.has("error") || !code || !deviceId || !returnedState
      || !expectedState || returnedState !== expectedState || !verifier) {
    return fail("vk-failed");
  }

  const clientId = process.env.VK_ID_CLIENT_ID;
  const clientSecret = process.env.VK_ID_CLIENT_SECRET;
  const redirectUri = process.env.VK_ID_REDIRECT_URI
    || (process.env.NEXT_PUBLIC_SITE_URL
      ? new URL("/api/account/social/vk/callback", process.env.NEXT_PUBLIC_SITE_URL).toString()
      : "");
  if (!clientId || !clientSecret || !redirectUri) return fail("vk-unavailable");

  try {
    const tokenUrl = new URL("https://id.vk.ru/oauth2/auth");
    tokenUrl.search = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      redirect_uri: redirectUri,
      code_verifier: verifier,
      state: expectedState,
      device_id: deviceId,
    }).toString();

    const tokenResponse = await fetch(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code }),
      cache: "no-store",
    });
    if (!tokenResponse.ok) return fail("vk-failed");
    const tokenData = await tokenResponse.json() as {
      access_token?: string;
      user_id?: string | number;
      state?: string;
      device_id?: string;
      scope?: string;
    };
    if (!tokenData.access_token || tokenData.state !== expectedState
        || (tokenData.device_id && tokenData.device_id !== deviceId)) {
      return fail("vk-failed");
    }

    const infoUrl = new URL("https://id.vk.ru/oauth2/user_info");
    infoUrl.searchParams.set("client_id", clientId);
    const infoResponse = await fetch(infoUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ access_token: tokenData.access_token }),
      cache: "no-store",
    });
    if (!infoResponse.ok) return fail("vk-failed");

    const infoData = await infoResponse.json() as {
      user?: {
        user_id?: string | number;
        first_name?: string;
        last_name?: string;
        avatar?: string;
        email?: string;
      };
    };
    const profile = infoData.user;
    const providerUserId = String(profile?.user_id ?? tokenData.user_id ?? "");
    if (!providerUserId || providerUserId === "undefined") return fail("vk-failed");

    const displayName = [profile?.first_name, profile?.last_name]
      .filter((part): part is string => typeof part === "string" && part.length > 0)
      .join(" ")
      .slice(0, 100) || null;
    const avatarUrl = typeof profile?.avatar === "string" && /^https:\/\//i.test(profile.avatar)
      ? profile.avatar.slice(0, 1000)
      : null;

    const existing = await prisma.customerSocialIdentity.findUnique({
      where: { provider_providerUserId: { provider: "VK_ID", providerUserId } },
      include: { customer: { select: { id: true, role: true, status: true } } },
    });

    if (current) {
      if (current.role !== "CUSTOMER") return fail("forbidden");
      if (existing && existing.customerId !== current.customerId) return fail("already-linked");
      await prisma.customerSocialIdentity.upsert({
        where: { provider_providerUserId: { provider: "VK_ID", providerUserId } },
        create: {
          customerId: current.customerId,
          provider: "VK_ID",
          providerUserId,
          displayName,
          username: null,
          avatarUrl,
        },
        update: { displayName, avatarUrl },
      });
      return clearFlowCookies(NextResponse.redirect(accountUrl("/account?social=vk-linked")), jar);
    }

    if (!existing || existing.customer.role !== "CUSTOMER" || existing.customer.status !== "ACTIVE") {
      return fail("vk-link-required");
    }

    await createCustomerSession(existing.customer.id);
    await getOrCreateCart(existing.customer.id);
    return clearFlowCookies(NextResponse.redirect(accountUrl("/account?social=vk-signed-in")), jar);
  } catch {
    return fail("vk-failed");
  }
}
