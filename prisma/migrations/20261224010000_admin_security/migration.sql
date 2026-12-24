CREATE TABLE "AdminLoginThrottle" (
  "key" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "windowStartedAt" TIMESTAMP(3) NOT NULL,
  "lockedUntil" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AdminLoginThrottle_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "AdminLoginThrottle_updatedAt_idx"
  ON "AdminLoginThrottle"("updatedAt");
