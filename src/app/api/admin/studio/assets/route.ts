import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/customer-session";
import { hasSameOriginRequest } from "@/lib/request-security";
import {
  deleteStudioObject,
  isStudioStorageConfigured,
  putStudioObject,
  StudioStorageNotConfiguredError,
} from "@/lib/studio-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;

function detectImage(bytes: Buffer): { mime: string; extension: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", extension: "jpg" };
  }
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return { mime: "image/png", extension: "png" };
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return { mime: "image/webp", extension: "webp" };
  }
  return null;
}

function parseDimension(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string" || !/^\d{1,5}$/.test(value)) return null;
  const dimension = Number(value);
  return Number.isInteger(dimension) && dimension >= 1 && dimension <= 12000
    ? dimension
    : null;
}

export async function GET() {
  if (!(await getAdminSession("PRODUCTS_READ"))) {
    return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  }

  const assets = await prisma.studioAsset.findMany({
    orderBy: { createdAt: "desc" },
    take: 40,
    select: {
      id: true,
      name: true,
      originalFileName: true,
      originalMimeType: true,
      sizeBytes: true,
      sourceWidth: true,
      sourceHeight: true,
      status: true,
      maskKey: true,
      previewKey: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({
    configured: isStudioStorageConfigured(),
    assets: assets.map(({ maskKey, previewKey, ...asset }) => ({ ...asset, hasMask: Boolean(maskKey), hasPreview: Boolean(previewKey) })),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!(await getAdminSession("PRODUCTS_WRITE"))) {
    return NextResponse.json({ error: "Требуется вход." }, { status: 401 });
  }
  if (!hasSameOriginRequest(request)) {
    return NextResponse.json({ error: "Недопустимый источник запроса." }, { status: 403 });
  }
  if (!isStudioStorageConfigured()) {
    return NextResponse.json({
      error: "Хранилище фотографий пока не подключено. Активируйте Cloudflare R2 и добавьте R2-переменные в Render.",
      code: "STUDIO_STORAGE_NOT_CONFIGURED",
    }, { status: 503 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Не удалось прочитать файл изображения." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Выберите изображение." }, { status: 400 });
  }
  if (file.size < 1 || file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: "Размер исходника должен быть не более 15 МБ." }, { status: 413 });
  }

  const width = parseDimension(form.get("width"));
  const height = parseDimension(form.get("height"));
  if (!width || !height || width * height > MAX_PIXELS) {
    return NextResponse.json({ error: "Изображение имеет недопустимые размеры." }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const detected = detectImage(bytes);
  if (!detected) {
    return NextResponse.json({ error: "Поддерживаются только JPEG, PNG и WebP." }, { status: 415 });
  }

  const id = randomUUID();
  const originalKey = `miola/studio/${id}/original.${detected.extension}`;
  const safeName = file.name.replace(/[/\\]/g, "_").replace(/[\u0000-\u001f]/g, "_").trim().slice(0, 180) || "photo";
  const formName = form.get("name");
  const name = typeof formName === "string" && formName.trim()
    ? formName.trim().slice(0, 140)
    : safeName.replace(/\.[^.]+$/, "");

  try {
    await putStudioObject(originalKey, bytes, detected.mime);
    const asset = await prisma.studioAsset.create({
      data: {
        id,
        name,
        originalFileName: safeName,
        originalMimeType: detected.mime,
        originalKey,
        sizeBytes: bytes.byteLength,
        sourceWidth: width,
        sourceHeight: height,
        status: "ORIGINAL_UPLOADED",
      },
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
    return NextResponse.json({ asset }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    await deleteStudioObject(originalKey).catch(() => undefined);
    if (error instanceof StudioStorageNotConfiguredError) {
      return NextResponse.json({ error: "Хранилище R2 не настроено." }, { status: 503 });
    }
    throw error;
  }
}
