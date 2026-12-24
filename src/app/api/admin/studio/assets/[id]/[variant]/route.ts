import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/customer-session";
import { getStudioObject } from "@/lib/studio-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; variant: string }> };

export async function GET(_request: Request, context: Context) {
  if (!(await getAdminSession("PRODUCTS_READ"))) {
    return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  }

  const { id, variant } = await context.params;
  const asset = await prisma.studioAsset.findUnique({
    where: { id },
    select: { originalKey: true, originalMimeType: true, maskKey: true, previewKey: true },
  });
  if (!asset) return NextResponse.json({ error: "Изображение не найдено." }, { status: 404 });

  const key = variant === "original"
    ? asset.originalKey
    : variant === "mask" ? asset.maskKey
    : variant === "preview" ? asset.previewKey
    : null;
  if (!key) return NextResponse.json({ error: "Эта версия изображения ещё не сохранена." }, { status: 404 });

  try {
    const object = await getStudioObject(key);
    return new Response(Uint8Array.from(object.body), {
      headers: {
        "Content-Type": variant === "original" ? asset.originalMimeType : "image/png",
        "Content-Length": String(object.body.byteLength),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch {
    return NextResponse.json({ error: "Не удалось загрузить изображение из хранилища." }, { status: 502 });
  }
}
