import { createHash, randomBytes } from "node:crypto";

export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
export const PASSWORD_RESET_WINDOW_MS = 15 * 60 * 1000;
export const PASSWORD_RESET_MAX_REQUESTS = 3;

export function createPasswordResetToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashPasswordResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function passwordResetThrottleKey(email: string, ip: string): string {
  return createHash("sha256")
    .update("customer-password-reset|" + email.trim().toLowerCase() + "|" + ip)
    .digest("hex");
}

export function getRequestIp(request: Request): string {
  return request.headers.get("cf-connecting-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
}

export function getPasswordResetBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (!configured) throw new Error("NEXT_PUBLIC_SITE_URL is required");
  const url = new URL(configured);
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("Password reset URL must use HTTPS in production");
  }
  return url.origin;
}

export async function sendPasswordResetEmail(email: string, resetUrl: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) throw new Error("Email delivery is not configured");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Восстановление доступа — ТМ MiOla",
      text: "Для смены пароля перейдите по ссылке (действует 30 минут): " + resetUrl
        + "\nЕсли вы не запрашивали восстановление, проигнорируйте это письмо.",
      html: "<div style=\"font-family:Arial,sans-serif;line-height:1.6;color:#292522\">"
        + "<h1 style=\"font-size:22px\">Восстановление доступа</h1>"
        + "<p>Вы запросили смену пароля для аккаунта ТМ MiOla.</p>"
        + "<p><a href=\"" + resetUrl + "\" style=\"display:inline-block;padding:12px 20px;background:#292522;color:#fff;text-decoration:none;border-radius:8px\">Задать новый пароль</a></p>"
        + "<p>Ссылка действует 30 минут и может быть использована только один раз.</p>"
        + "<p>Если вы не запрашивали восстановление, проигнорируйте это письмо.</p></div>",
    }),
  });
  if (!response.ok) throw new Error("Email provider rejected the message with status " + response.status);
}
