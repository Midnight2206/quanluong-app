import assert from "node:assert/strict";
import test from "node:test";
import {
  NEWTABLE_FILTER_DEBOUNCE_MS,
  applyNewtableFilterChange,
  canSeeLttpPartnerPrice,
  hasNewtableFilter,
  matchNewtableRow,
} from "./lttpNewtableFilters.js";

test("debounce is long enough to avoid filtering on every keystroke", () => {
  assert.equal(NEWTABLE_FILTER_DEBOUNCE_MS, 300);
});

test("typing a name clears code and resets group and supplier to all", () => {
  const next = applyNewtableFilterChange(
    { groupId: "3", supplierId: "9", name: "", code: "GAO" },
    { field: "name", value: "gạo" },
  );
  assert.deepEqual(next, { groupId: "", supplierId: "", name: "gạo", code: "" });
});

test("typing a code clears name and resets group and supplier to all", () => {
  const next = applyNewtableFilterChange(
    { groupId: "3", supplierId: "9", name: "Gạo", code: "" },
    { field: "code", value: "GAO01" },
  );
  assert.deepEqual(next, { groupId: "", supplierId: "", name: "", code: "GAO01" });
});

test("changing group or supplier keeps name and code", () => {
  const next = applyNewtableFilterChange(
    { groupId: "", supplierId: "", name: "", code: "" },
    { field: "groupId", value: "4" },
  );
  assert.equal(next.groupId, "4");
  assert.equal(next.name, "");
  assert.equal(next.code, "");
});

test("empty filters are inactive", () => {
  assert.equal(hasNewtableFilter({ groupId: "", supplierId: "", name: "  ", code: "" }), false);
  assert.equal(hasNewtableFilter({ groupId: "1", supplierId: "", name: "", code: "" }), true);
});

test("only level-1 admin and superadmin see partner price", () => {
  assert.equal(canSeeLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: 0 } }), true);
  assert.equal(canSeeLttpPartnerPrice({ type: { name: "superadmin" } }), true);
  assert.equal(canSeeLttpPartnerPrice({ type: { name: "user" }, unit: { depth: 0 } }), false);
  assert.equal(canSeeLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: 1 } }), false);
});

test("row match uses group, supplier, name, and code", () => {
  const row = { name: "Gạo tẻ", code: "GAO01" };
  const commodity = { groupId: 2, defaultLttpSupplier: { id: 8 } };
  assert.equal(
    matchNewtableRow(row, commodity, { groupId: "2", supplierId: "8", name: "gạo", code: "" }),
    true,
  );
  assert.equal(
    matchNewtableRow(row, commodity, { groupId: "3", supplierId: "", name: "", code: "" }),
    false,
  );
  assert.equal(
    matchNewtableRow(row, commodity, { groupId: "", supplierId: "", name: "", code: "gao" }),
    true,
  );
});
