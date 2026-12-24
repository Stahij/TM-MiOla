CREATE TYPE "AccountRole" AS ENUM ('CUSTOMER', 'ADMIN');

ALTER TABLE "CustomerUser"
  ADD COLUMN "role" "AccountRole" NOT NULL DEFAULT 'CUSTOMER';

-- Promote matching customer records to the administrator identity and retain
-- the administrator's existing password hash. Their orders and sessions keep
-- the same CustomerUser id.
UPDATE "CustomerUser" AS customer
SET "role" = 'ADMIN',
    "passwordHash" = admin."passwordHash",
    "displayName" = admin."displayName",
    "updatedAt" = CURRENT_TIMESTAMP
FROM "AdminUser" AS admin
WHERE LOWER(customer."email") = LOWER(admin."email");

-- Move administrator accounts that do not yet have a customer record.
INSERT INTO "CustomerUser" (
  "id", "email", "passwordHash", "displayName", "phone", "role",
  "status", "emailVerifiedAt", "createdAt", "updatedAt"
)
SELECT
  admin."id", admin."email", admin."passwordHash", admin."displayName", NULL,
  'ADMIN', 'ACTIVE', NULL, admin."createdAt", admin."updatedAt"
FROM "AdminUser" AS admin
WHERE NOT EXISTS (
  SELECT 1 FROM "CustomerUser" AS customer
  WHERE LOWER(customer."email") = LOWER(admin."email")
);

DROP TABLE "AdminUser";
