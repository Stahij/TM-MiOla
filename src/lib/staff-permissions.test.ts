import test from "node:test";
import assert from "node:assert/strict";
import { canAccessAdminRoute, hasStaffPermission } from "./staff-permissions";

test("staff without a grant is denied", () => {
  assert.equal(hasStaffPermission(false, [], "PRODUCTS_READ"), false);
});
test("staff can perform only explicitly granted operations", () => {
  assert.equal(hasStaffPermission(false, ["PRODUCTS_READ"], "PRODUCTS_READ"), true);
  assert.equal(hasStaffPermission(false, ["PRODUCTS_READ"], "PRODUCTS_WRITE"), false);
});
test("superadmin bypasses individual grants", () => {
  assert.equal(hasStaffPermission(true, [], "ORDERS_WRITE"), true);
});
test("staff access fails closed when route permission metadata is omitted", () => {
  assert.equal(canAccessAdminRoute(true, false, ["ORDERS_READ"], undefined), false);
});
test("legacy owner session remains compatible during migration", () => {
  assert.equal(canAccessAdminRoute(false, true, [], undefined), true);
});
