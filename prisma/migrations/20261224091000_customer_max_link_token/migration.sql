CREATE TABLE "MaxMiniAppLinkToken" (
  "id" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MaxMiniAppLinkToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MaxMiniAppLinkToken_tokenHash_key" ON "MaxMiniAppLinkToken"("tokenHash");
CREATE INDEX "MaxMiniAppLinkToken_customerId_expiresAt_idx" ON "MaxMiniAppLinkToken"("customerId", "expiresAt");
CREATE INDEX "MaxMiniAppLinkToken_expiresAt_idx" ON "MaxMiniAppLinkToken"("expiresAt");

ALTER TABLE "MaxMiniAppLinkToken"
ADD CONSTRAINT "MaxMiniAppLinkToken_customerId_fkey"
FOREIGN KEY ("customerId") REFERENCES "CustomerUser"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
