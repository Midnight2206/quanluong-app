import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";
process.env.JWT_ACCESS_SECRET ||= "test-secret-test-secret-test-secret";
process.env.SESSION_SECRET ||= "test-session-test-session-test-session";

const { assertItemManageScope } = await import("./lttp-item-manage.service.js");

const scope = { mode: "subtree", unitIds: [10, 11, 99] };

test("read or write is blocked when logical unit is outside effectiveUnitIds", () => {
  assert.throws(
    () =>
      assertItemManageScope(scope, [10, 11], {
        logicalUnitId: 99,
      }),
    /ngoài nhánh|FORBIDDEN|403|ngoài/i,
  );
});

test("read or write is allowed when logical unit is inside effectiveUnitIds", () => {
  assert.doesNotThrow(() =>
    assertItemManageScope(scope, [10, 11], {
      logicalUnitId: 10,
    }),
  );
});

test("raw injected unit outside the working branch cannot pass the price-board scope check", () => {
  try {
    assertItemManageScope(scope, [10, 11], { logicalUnitId: 99 });
    assert.fail("expected scope rejection");
  } catch (err) {
    assert.equal(err.statusCode, 403);
  }
});
