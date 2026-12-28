import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  clearDraftMemory,
  setDraftStoreForTest,
} from "../../../lib/clientPersist/drafts.js";
import { draftKey } from "../../../lib/clientPersist/keys.js";
import {
  NEWTABLE_FILTER_DEBOUNCE_MS,
  NEWTABLE_FILTER_DRAFT_TYPE,
  applyNewtableFilterChange,
  canSeeLttpPartnerPrice,
  hasNewtableFilter,
  loadNewtableFilters,
  matchNewtableRow,
  normalizeNewtableFilters,
  saveNewtableFilters,
} from "./lttpNewtableFilters.js";

const idb = new Map();

function installMemoryStore() {
  idb.clear();
  clearDraftMemory();
  setDraftStoreForTest({
    get: async (id) => idb.get(id) ?? undefined,
    put: async (record) => {
      idb.set(record.id, record);
    },
    delete: async (id) => {
      idb.delete(id);
    },
  });
}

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

test("normalize keeps exclusive name/code and string ids", () => {
  assert.deepEqual(normalizeNewtableFilters(null), {
    groupId: "",
    supplierId: "",
    name: "",
    code: "",
  });
  assert.deepEqual(
    normalizeNewtableFilters({ groupId: 4, supplierId: 8, name: "  ", code: "" }),
    { groupId: "4", supplierId: "8", name: "", code: "" },
  );
  assert.deepEqual(
    normalizeNewtableFilters({ groupId: "3", supplierId: "9", name: "gạo", code: "GAO" }),
    { groupId: "", supplierId: "", name: "gạo", code: "" },
  );
  assert.deepEqual(
    normalizeNewtableFilters({ groupId: "3", supplierId: "9", name: "", code: "GAO01" }),
    { groupId: "", supplierId: "", name: "", code: "GAO01" },
  );
});

test("save and restore newtable filters from IndexedDB draft store", async () => {
  installMemoryStore();
  await saveNewtableFilters({
    userId: 7,
    unitId: 11,
    filters: { groupId: "2", supplierId: "8", name: "", code: "" },
  });
  const restored = await loadNewtableFilters({ userId: 7, unitId: 11 });
  assert.deepEqual(restored, { groupId: "2", supplierId: "8", name: "", code: "" });
  assert.equal(hasNewtableFilter(restored), true);
  const key = draftKey(7, NEWTABLE_FILTER_DRAFT_TYPE, 11);
  assert.ok(idb.has(key));
});

test("filter drafts are split by user and unit", async () => {
  installMemoryStore();
  await saveNewtableFilters({
    userId: 7,
    unitId: 11,
    filters: { groupId: "2", supplierId: "", name: "", code: "" },
  });
  await saveNewtableFilters({
    userId: 7,
    unitId: 12,
    filters: { groupId: "", supplierId: "", name: "gạo", code: "" },
  });
  await saveNewtableFilters({
    userId: 8,
    unitId: 11,
    filters: { groupId: "", supplierId: "5", name: "", code: "" },
  });
  assert.deepEqual(await loadNewtableFilters({ userId: 7, unitId: 11 }), {
    groupId: "2",
    supplierId: "",
    name: "",
    code: "",
  });
  assert.deepEqual(await loadNewtableFilters({ userId: 7, unitId: 12 }), {
    groupId: "",
    supplierId: "",
    name: "gạo",
    code: "",
  });
  assert.deepEqual(await loadNewtableFilters({ userId: 8, unitId: 11 }), {
    groupId: "",
    supplierId: "5",
    name: "",
    code: "",
  });
});

test("blocked IndexedDB falls back to empty filters and does not throw", async () => {
  clearDraftMemory();
  setDraftStoreForTest({
    get: async () => {
      throw new Error("indexedDB unavailable");
    },
    put: async () => {
      throw new Error("indexedDB unavailable");
    },
    delete: async () => {
      throw new Error("indexedDB unavailable");
    },
  });
  await saveNewtableFilters({
    userId: 7,
    unitId: 11,
    filters: { groupId: "2", supplierId: "", name: "", code: "" },
  });
  clearDraftMemory();
  const restored = await loadNewtableFilters({ userId: 7, unitId: 11 });
  assert.deepEqual(restored, { groupId: "", supplierId: "", name: "", code: "" });
  installMemoryStore();
});

test("newtable filter fields opt out of dirty/yellow unsaved marks; price inputs stay markable", () => {
  const panel = readFileSync(new URL("./AdminLttpPanel.jsx", import.meta.url), "utf8");
  const persistHook = readFileSync(
    new URL("../../../hooks/useDraftPersist.js", import.meta.url),
    "utf8",
  );
  assert.match(panel, /data-ui-preference=["']true["']/);
  assert.match(panel, /id="lttp-newtable-group"/);
  assert.match(panel, /id="lttp-newtable-supplier"/);
  assert.match(panel, /id="lttp-newtable-name"/);
  assert.match(panel, /id="lttp-newtable-code"/);
  const newtableAt = panel.indexOf('{sub === "newtable"');
  const dateAt = panel.indexOf("Ngày áp dụng");
  const priceAt = panel.indexOf("Đơn giá mới (VNĐ)");
  assert.ok(newtableAt >= 0, "newtable block missing");
  assert.ok(dateAt > newtableAt, "date field missing after newtable filters");
  assert.ok(priceAt > dateAt, "price inputs missing after newtable filters");
  const searchBlock = panel.slice(newtableAt, dateAt);
  assert.match(searchBlock, /data-ui-preference=["']true["']/);
  assert.match(searchBlock, /lttp-newtable-group/);
  assert.match(searchBlock, /lttp-newtable-code/);
  assert.doesNotMatch(searchBlock, /Đơn giá mới/);
  const priceBlock = panel.slice(priceAt, priceAt + 2200);
  assert.match(priceBlock, /type="number"/);
  assert.doesNotMatch(priceBlock, /data-ui-preference=["']true["']/);
  assert.match(persistHook, /lttp-newtable-filters/);
  assert.match(panel, /draftType:\s*NEWTABLE_FILTER_DRAFT_TYPE|draftType:\s*["']lttp-newtable-filters["']/);
  assert.match(panel, /normalizeNewtableFilters\(storedNewtableFilters\)/);
});
