import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

type StudioStorageConfig = {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

let client: S3Client | null = null;
let config: StudioStorageConfig | null = null;

export class StudioStorageNotConfiguredError extends Error {
  constructor() {
    super("Cloudflare R2 storage is not configured.");
    this.name = "StudioStorageNotConfiguredError";
  }
}

export function getStudioStorageConfig(): StudioStorageConfig | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();

  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) return null;
  return { accountId, bucket, accessKeyId, secretAccessKey };
}

export function isStudioStorageConfigured(): boolean {
  return getStudioStorageConfig() !== null;
}

function getClient(): { client: S3Client; config: StudioStorageConfig } {
  const current = getStudioStorageConfig();
  if (!current) throw new StudioStorageNotConfiguredError();

  if (
    !client ||
    !config ||
    config.accountId !== current.accountId ||
    config.bucket !== current.bucket ||
    config.accessKeyId !== current.accessKeyId ||
    config.secretAccessKey !== current.secretAccessKey
  ) {
    client?.destroy();
    client = new S3Client({
      region: "auto",
      endpoint: `https://${current.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: current.accessKeyId,
        secretAccessKey: current.secretAccessKey,
      },
      maxAttempts: 3,
    });
    config = current;
  }

  return { client, config: current };
}

export async function putStudioObject(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  const current = getClient();
  await current.client.send(new PutObjectCommand({
    Bucket: current.config.bucket,
    Key: key,
    Body: body,
    ContentLength: body.byteLength,
    ContentType: contentType,
    CacheControl: "private, no-store",
  }));
}

export async function getStudioObject(key: string): Promise<{
  body: Buffer;
  contentType: string;
}> {
  const current = getClient();
  const response = await current.client.send(new GetObjectCommand({
    Bucket: current.config.bucket,
    Key: key,
  }));
  if (!response.Body) throw new Error("STUDIO_OBJECT_EMPTY");

  const bytes = await response.Body.transformToByteArray();
  return {
    body: Buffer.from(bytes),
    contentType: response.ContentType || "application/octet-stream",
  };
}

export async function deleteStudioObject(key: string): Promise<void> {
  const current = getClient();
  await current.client.send(new DeleteObjectCommand({
    Bucket: current.config.bucket,
    Key: key,
  }));
}
