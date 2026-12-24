import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomerSession, createCustomerSession } from "@/lib/customer-session";
import { getOrCreateCart } from "@/lib/cart";
import { validateMaxInitData } from "@/lib/max-mini-app-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REPLAY_RECORD_TTL_MS = 10 * 60 * 1000;

export async function POST(request: Request) {
  const botToken = process.env.MAX_BOT_TOKEN;
  if (!botToken) {
    return NextResponse.json({ error: "Авторизация через MAX пока не настроена." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Некорректный запрос." }, { status: 400 });
  }
  const initData = body && typeof body === "object" && "initData" in body
    && typeof body.initData === "string" ? body.initData : "";
  const validated = validateMaxInitData(initData, botToken);
  if (!validated) {
    return NextResponse.json({ error: "Подпись MAX недействительна или данные устарели." }, { status: 401 });
  }

  try {
    await prisma.maxMiniAppAuthUse.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    await prisma.maxMiniAppAuthUse.create({
      data: {
        payloadHash: validated.payloadHash,
        expiresAt: new Date(Date.now() + REPLAY_RECORD_TTL_MS),
      },
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "Эти данные MAX уже использованы. Перезапустите мини-приложение." }, { status: 409 });
    }
    return NextResponse.json({ error: "Не удалось проверить повторное использование данных." }, { status: 500 });
  }

  const current = await getCustomerSession();
  if (current && current.role !== "CUSTOMER") {
    return NextResponse.json({ error: "MAX доступен только для покупательских аккаунтов." }, { status: 403 });
  }

  const providerUserId = validated.providerUserId;
  const existing = await prisma.customerSocialIdentity.findUnique({
    where: { provider_providerUserId: { provider: "MAX_MINI_APP", providerUserId } },
    include: { customer: { select: { id: true, role: true, status: true } } },
  });

  // The fixed `signin` launch marker opens the Mini App without a pairing token.
  // All other non-empty start parameters are treated as one-time account-link tokens.
  if (validated.startParam && validated.startParam !== "signin") {
    const tokenHash = createHash("sha256").update(validated.startParam, "utf8").digest("hex");
    const linkToken = await prisma.maxMiniAppLinkToken.findUnique({
      where: { tokenHash },
      include: { customer: { select: { id: true, role: true, status: true } } },
    });

    if (!linkToken || linkToken.usedAt || linkToken.expiresAt <= new Date()
      || linkToken.customer.role !== "CUSTOMER" || linkToken.customer.status !== "ACTIVE") {
      return NextResponse.json({ error: "Ссылка для привязки MAX недействительна или истекла. Создайте новую в личном кабинете." }, { status: 409 });
    }
    if (current && current.customerId !== linkToken.customerId) {
      return NextResponse.json({ error: "В этом браузере выполнен вход в другой аккаунт магазина. Выйдите и повторите привязку." }, { status: 409 });
    }
    if (existing && existing.customerId !== linkToken.customerId) {
      return NextResponse.json({ error: "Этот профиль MAX уже привязан к другому аккаунту." }, { status: 409 });
    }

    try {
      await prisma.$transaction(async tx => {
        const consumed = await tx.maxMiniAppLinkToken.updateMany({
          where: { id: linkToken.id, usedAt: null, expiresAt: { gt: new Date() } },
          data: { usedAt: new Date() },
        });
        if (consumed.count !== 1) throw new Error("MAX_LINK_TOKEN_ALREADY_USED");
        await tx.customerSocialIdentity.upsert({
          where: { provider_providerUserId: { provider: "MAX_MINI_APP", providerUserId } },
          create: {
            customerId: linkToken.customerId,
            provider: "MAX_MINI_APP",
            providerUserId,
            displayName: validated.displayName,
            username: validated.username,
            avatarUrl: validated.avatarUrl,
          },
          update: {
            displayName: validated.displayName,
            username: validated.username,
            avatarUrl: validated.avatarUrl,
          },
        });
      });
      if (!current) {
        await createCustomerSession(linkToken.customerId);
        await getOrCreateCart(linkToken.customerId);
      }
      return NextResponse.json({ status: "linked" });
    } catch {
      return NextResponse.json({ error: "Ссылка MAX уже использована или не может быть применена." }, { status: 409 });
    }
  }

  if (current) {
    if (existing?.customerId === current.customerId) {
      return NextResponse.json({ status: "linked" });
    }
    return NextResponse.json({
      error: "Для привязки MAX используйте кнопку «Подключить MAX» в личном кабинете магазина.",
      code: "LINK_REQUIRED",
    }, { status: 409 });
  }

  if (existing && existing.customer.role === "CUSTOMER" && existing.customer.status === "ACTIVE") {
    await createCustomerSession(existing.customer.id);
    await getOrCreateCart(existing.customer.id);
    return NextResponse.json({ status: "signed-in" });
  }

  return NextResponse.json({
    error: "Сначала войдите в магазин, затем нажмите «Подключить MAX» в личном кабинете и откройте созданную ссылку.",
    code: "LINK_REQUIRED",
  }, { status: 409 });
}
