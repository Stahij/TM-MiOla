CREATE TYPE "StudioAssetStatus" AS ENUM ('ORIGINAL_UPLOADED', 'MASK_SAVED', 'READY');

CREATE TABLE "StudioAsset" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "originalFileName" TEXT NOT NULL,
  "originalMimeType" TEXT NOT NULL,
  "originalKey" TEXT NOT NULL,
  "maskKey" TEXT,
  "previewKey" TEXT,
  "sizeBytes" INTEGER NOT NULL,
  "sourceWidth" INTEGER NOT NULL,
  "sourceHeight" INTEGER NOT NULL,
  "status" "StudioAssetStatus" NOT NULL DEFAULT 'ORIGINAL_UPLOADED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StudioAsset_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StudioAsset_originalKey_key" ON "StudioAsset"("originalKey");
CREATE INDEX "StudioAsset_createdAt_idx" ON "StudioAsset"("createdAt");
CREATE INDEX "StudioAsset_status_createdAt_idx" ON "StudioAsset"("status", "createdAt");
