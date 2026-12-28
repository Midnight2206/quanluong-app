import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";
process.env.JWT_ACCESS_SECRET ||= "test-secret-test-secret-test-secret";
process.env.SESSION_SECRET ||= "test-session-test-session-test-session";

const { lttpCommodityNotifyHref } = await import("./lttp-commodity-notify.js");
const { canViewLttpPartnerPrice, resolvePartnerPriceWrite } = await import("./lttp-partner-price-access.js");
const { assertItemManageScope } = await import("./lttp-item-manage.service.js");

test("notification href points at the item detail route", () => {
  assert.equal(lttpCommodityNotifyHref(17), "/dashboard/lttp/17");
});

test("partner price write stays limited to level-1 admin and superadmin", () => {
  assert.equal(canViewLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: 0 } }), true);
  assert.equal(canViewLttpPartnerPrice({ type: { name: "user" }, unit: { depth: 0 } }), false);
  assert.throws(
    () => resolvePartnerPriceWrite({ requested: 9, previous: 8, allowed: false }),
    /giá đối tác/i,
  );
});

test("item manage write is blocked outside effectiveUnitIds", () => {
  const scope = { mode: "subtree", unitIds: [10, 11, 99] };
  assert.throws(
    () => assertItemManageScope(scope, [10, 11], { logicalUnitId: 99 }),
    /ngoài nhánh|FORBIDDEN|403|ngoài/i,
  );
  assert.doesNotThrow(() => assertItemManageScope(scope, [10, 11], { logicalUnitId: 10 }));
});
