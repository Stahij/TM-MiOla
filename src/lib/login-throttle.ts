import { prisma } from "@/lib/prisma";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;

/**
 * Atomically increments a failed-login counter in PostgreSQL.
 * The row lock taken by ON CONFLICT prevents concurrent requests from
 * overwriting one another's increments.
 */
export async function recordCustomerLoginFailure(key: string, now: Date): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO "AdminLoginThrottle"
      ("key", "attempts", "windowStartedAt", "lockedUntil", "updatedAt")
    VALUES
      (${key}, 1, ${now}, NULL, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "attempts" = CASE
        WHEN EXCLUDED."windowStartedAt" - "AdminLoginThrottle"."windowStartedAt"
          >= (${WINDOW_MS} * INTERVAL '1 millisecond') THEN 1
        ELSE "AdminLoginThrottle"."attempts" + 1
      END,
      "windowStartedAt" = CASE
        WHEN EXCLUDED."windowStartedAt" - "AdminLoginThrottle"."windowStartedAt"
          >= (${WINDOW_MS} * INTERVAL '1 millisecond')
        THEN EXCLUDED."windowStartedAt"
        ELSE "AdminLoginThrottle"."windowStartedAt"
      END,
      "lockedUntil" = CASE
        WHEN EXCLUDED."windowStartedAt" - "AdminLoginThrottle"."windowStartedAt"
          >= (${WINDOW_MS} * INTERVAL '1 millisecond') THEN NULL
        WHEN "AdminLoginThrottle"."attempts" + 1 >= ${MAX_FAILURES}
          THEN EXCLUDED."windowStartedAt" + (${LOCK_MS} * INTERVAL '1 millisecond')
        ELSE NULL
      END,
      "updatedAt" = EXCLUDED."updatedAt"
  `;
}

export async function recordStaffLoginFailure(key: string, now: Date): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO "StaffLoginThrottle"
      ("key", "attempts", "windowStartedAt", "lockedUntil", "updatedAt")
    VALUES
      (${key}, 1, ${now}, NULL, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "attempts" = CASE
        WHEN EXCLUDED."windowStartedAt" - "StaffLoginThrottle"."windowStartedAt"
          >= (${WINDOW_MS} * INTERVAL '1 millisecond') THEN 1
        ELSE "StaffLoginThrottle"."attempts" + 1
      END,
      "windowStartedAt" = CASE
        WHEN EXCLUDED."windowStartedAt" - "StaffLoginThrottle"."windowStartedAt"
          >= (${WINDOW_MS} * INTERVAL '1 millisecond')
        THEN EXCLUDED."windowStartedAt"
        ELSE "StaffLoginThrottle"."windowStartedAt"
      END,
      "lockedUntil" = CASE
        WHEN EXCLUDED."windowStartedAt" - "StaffLoginThrottle"."windowStartedAt"
          >= (${WINDOW_MS} * INTERVAL '1 millisecond') THEN NULL
        WHEN "StaffLoginThrottle"."attempts" + 1 >= ${MAX_FAILURES}
          THEN EXCLUDED."windowStartedAt" + (${LOCK_MS} * INTERVAL '1 millisecond')
        ELSE NULL
      END,
      "updatedAt" = EXCLUDED."updatedAt"
  `;
}
