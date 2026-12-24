import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/customer-session";
import { hasSameOriginRequest } from "@/lib/request-security";
import { putStudioObject, StudioStorageNotConfiguredError } from "@/lib/studio-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const MAX_DERIVATIVE_BYTES = 20 * 1024 * 1024;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function isPng(bytes: Buffer): boolean {
  return bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE);
}

export async function PATCH(request: Request, context: Context) {
  if (!(await getAdminSession("PRODUCTS_WRITE"))) {
    return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  }
  if (!hasSameOriginRequest(request)) {
    return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  }

  const { id } = await context.params;
  const asset = await prisma.studioAsset.findUnique({ where: { id } });
  if (!asset) return NextResponse.json({ error: "Исходник не найден." }, { status: 404 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Не удалось прочитать результат редактирования." }, { status: 400 });
  }

  const maskFile = form.get("mask");
  const previewFile = form.get("preview");
  if (!(maskFile instanceof File) || !(previewFile instanceof File)) {
    return NextResponse.json({ error: "Для сохранения нужны маска и итоговое превью." }, { status: 400 });
  }
  if (
    maskFile.size < 1 || previewFile.size < 1 ||
    maskFile.size > MAX_DERIVATIVE_BYTES || previewFile.size > MAX_DERIVATIVE_BYTES
  ) {
    return NextResponse.json({ error: "Файл маски или превью превышает 20 МБ." }, { status: 413 });
  }

  const [maskBytes, previewBytes] = await Promise.all([
    maskFile.arrayBuffer().then(value => Buffer.from(value)),
    previewFile.arrayBuffer().then(value => Buffer.from(value)),
  ]);
  if (!isPng(maskBytes) || !isPng(previewBytes)) {
    return NextResponse.json({ error: "Маска и превью должны быть PNG." }, { status: 415 });
  }

  const maskKey = `miola/studio/${id}/mask.png`;
  const previewKey = `miola/studio/${id}/preview.png`;

  try {
    await putStudioObject(maskKey, maskBytes, "image/png");
    await putStudioObject(previewKey, previewBytes, "image/png");
    const updated = await prisma.studioAsset.update({
      where: { id },
      data: { maskKey, previewKey, status: "READY" },
      select: {
        id: true,
        name: true,
        originalFileName: true,
        originalMimeType: true,
        sizeBytes: true,
        sourceWidth: true,
        sourceHeight: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return NextResponse.json({ asset: { ...updated, hasMask: true, hasPreview: true } }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof StudioStorageNotConfiguredError) {
      return NextResponse.json({ error: "Хранилище R2 не настроено." }, { status: 503 });
    }
    throw error;
  }
}
