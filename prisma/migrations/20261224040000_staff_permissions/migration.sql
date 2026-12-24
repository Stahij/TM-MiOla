CREATE TYPE "StaffPermission" AS ENUM (
  'DASHBOARD_READ',
  'PRODUCTS_READ',
  'PRODUCTS_WRITE',
  'ORDERS_READ',
  'ORDERS_WRITE'
);
CREATE TABLE "StaffPermissionGrant" (
  "staffId" TEXT NOT NULL,
  "permission" "StaffPermission" NOT NULL,
  "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "grantedBy" TEXT,
  CONSTRAINT "StaffPermissionGrant_pkey" PRIMARY KEY ("staffId", "permission")
);
CREATE INDEX "StaffPermissionGrant_permission_idx" ON "StaffPermissionGrant"("permission");
ALTER TABLE "StaffPermissionGrant"
  ADD CONSTRAINT "StaffPermissionGrant_staffId_fkey"
  FOREIGN KEY ("staffId") REFERENCES "StaffAccount"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
