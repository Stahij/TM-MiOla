
CREATE TYPE "StaffAccountStatus" AS ENUM ('ACTIVE', 'BLOCKED', 'DISABLED');

CREATE TABLE "StaffAccount" (
  "id" TEXT NOT NULL,
  "login" CHAR(4) NOT NULL,
  "displayName" TEXT NOT NULL,
  "pinHash" TEXT NOT NULL,
  "status" "StaffAccountStatus" NOT NULL DEFAULT 'ACTIVE',
  "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false,
  "requireLoginOverride" BOOLEAN,
  "requirePinOverride" BOOLEAN,
  "requireTotpOverride" BOOLEAN,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StaffAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StaffTotpCredential" (
  "id" TEXT NOT NULL,
  "staffId" TEXT NOT NULL,
  "encryptedSecret" TEXT,
  "enabledAt" TIMESTAMP(3),
  "lastAcceptedStep" BIGINT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StaffTotpCredential_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StaffSession" (
  "id" TEXT NOT NULL,
  "staffId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StaffSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StaffAuthPolicy" (
  "id" TEXT NOT NULL DEFAULT 'global',
  "requireLogin" BOOLEAN NOT NULL DEFAULT true,
  "requirePin" BOOLEAN NOT NULL DEFAULT true,
  "requireTotp" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "updatedByStaffId" TEXT,
  CONSTRAINT "StaffAuthPolicy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StaffAuthAudit" (
  "id" TEXT NOT NULL,
  "actorStaffId" TEXT,
  "targetStaffId" TEXT,
  "action" TEXT NOT NULL,
  "outcome" TEXT,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StaffAuthAudit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StaffLoginThrottle" (
  "key" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "windowStartedAt" TIMESTAMP(3) NOT NULL,
  "lockedUntil" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StaffLoginThrottle_pkey" PRIMARY KEY ("key")
);

CREATE UNIQUE INDEX "StaffAccount_login_key" ON "StaffAccount"("login");
CREATE INDEX "StaffAccount_status_createdAt_idx" ON "StaffAccount"("status", "createdAt");
CREATE UNIQUE INDEX "StaffTotpCredential_staffId_key" ON "StaffTotpCredential"("staffId");
CREATE INDEX "StaffSession_staffId_expiresAt_idx" ON "StaffSession"("staffId", "expiresAt");
CREATE INDEX "StaffSession_expiresAt_idx" ON "StaffSession"("expiresAt");
CREATE UNIQUE INDEX "StaffSession_tokenHash_key" ON "StaffSession"("tokenHash");
CREATE INDEX "StaffAuthAudit_actorStaffId_createdAt_idx" ON "StaffAuthAudit"("actorStaffId", "createdAt");
CREATE INDEX "StaffAuthAudit_targetStaffId_createdAt_idx" ON "StaffAuthAudit"("targetStaffId", "createdAt");
CREATE INDEX "StaffAuthAudit_action_createdAt_idx" ON "StaffAuthAudit"("action", "createdAt");
CREATE INDEX "StaffLoginThrottle_updatedAt_idx" ON "StaffLoginThrottle"("updatedAt");

ALTER TABLE "StaffTotpCredential"
  ADD CONSTRAINT "StaffTotpCredential_staffId_fkey"
  FOREIGN KEY ("staffId") REFERENCES "StaffAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StaffSession"
  ADD CONSTRAINT "StaffSession_staffId_fkey"
  FOREIGN KEY ("staffId") REFERENCES "StaffAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
