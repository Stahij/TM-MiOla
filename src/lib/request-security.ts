export function hasSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  // Requests from non-browser clients may omit Origin. Browser POST/fetch
  // requests provide it; when present, it must match the externally visible
  // scheme and host, not merely the hostname.
  if (!origin) return true;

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
