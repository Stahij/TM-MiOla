ALTER TYPE "CustomerAuthProvider" ADD VALUE 'MAX_MINI_APP';

CREATE TABLE "MaxMiniAppAuthUse" (
  "id" TEXT NOT NULL,
  "payloadHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MaxMiniAppAuthUse_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MaxMiniAppAuthUse_payloadHash_key" ON "MaxMiniAppAuthUse"("payloadHash");
CREATE INDEX "MaxMiniAppAuthUse_expiresAt_idx" ON "MaxMiniAppAuthUse"("expiresAt");
