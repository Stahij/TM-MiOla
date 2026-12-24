import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCustomerSession } from "@/lib/customer-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const session = await getCustomerSession();
  if (!session || session.role !== "CUSTOMER") {
    return NextResponse.json({ error: "Войдите в покупательский аккаунт перед подключением MAX." }, { status: 401 });
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await prisma.maxMiniAppLinkToken.deleteMany({
    where: { customerId: session.customerId, OR: [{ expiresAt: { lt: new Date() } }, { usedAt: { not: null } }] },
  });
  await prisma.maxMiniAppLinkToken.create({
    data: { customerId: session.customerId, tokenHash, expiresAt },
  });

  return NextResponse.json(
    { startParam: token, expiresAt: expiresAt.toISOString() },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
