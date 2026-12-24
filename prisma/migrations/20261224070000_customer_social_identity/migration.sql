CREATE TYPE "CustomerAuthProvider" AS ENUM ('TELEGRAM');

CREATE TABLE "CustomerSocialIdentity" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "provider" "CustomerAuthProvider" NOT NULL,
    "providerUserId" TEXT NOT NULL,
    "displayName" TEXT,
    "username" TEXT,
    "avatarUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerSocialIdentity_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CustomerSocialIdentity_provider_providerUserId_key"
ON "CustomerSocialIdentity"("provider", "providerUserId");

CREATE INDEX "CustomerSocialIdentity_customerId_provider_idx"
ON "CustomerSocialIdentity"("customerId", "provider");

ALTER TABLE "CustomerSocialIdentity"
ADD CONSTRAINT "CustomerSocialIdentity_customerId_fkey"
FOREIGN KEY ("customerId") REFERENCES "CustomerUser"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
