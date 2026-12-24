export function hasSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  // Cookie-authenticated browser mutations must carry an Origin header.
  // Non-browser integrations must use dedicated endpoints and credentials.
  if (!origin) return false;

  const forwardedHost = request.headers.get("x-forwarded-host");
  const hostHeader = forwardedHost || request.headers.get("host");
  const host = hostHeader?.split(",")[0]?.trim();
  if (!host) return false;

  const forwardedProto = request.headers.get("x-forwarded-proto");
  const protocol = (forwardedProto || new URL(request.url).protocol.replace(/:$/, ""))
    .split(",")[0]
    .trim()
    .toLowerCase();
  if (protocol !== "http" && protocol !== "https") return false;

  try {
    const originUrl = new URL(origin);
    const expectedOrigin = new URL(protocol + "://" + host).origin;
    return originUrl.origin === expectedOrigin;
  } catch {
    return false;
  }
}
