import assert from "node:assert/strict";
import test from "node:test";
import {
  historyRowsForPartnerTableWrite,
  partnerTableRowsFromPriceWrite,
} from "./lttp-partner-price-sync.js";

test("partner table write copies current LTTP and TGSX into history rows", () => {
  const rows = historyRowsForPartnerTableWrite({
    partnerRows: [
      { commodityId: 7, partnerUnitPrice: 16500 },
      { commodityId: 8, partnerUnitPrice: null },
    ],
    currentByCommodityId: new Map([
      [7, { unitPrice: 18000, tgsxPrice: 17000, partnerUnitPrice: null }],
      [8, { unitPrice: 3000, tgsxPrice: null, partnerUnitPrice: 2800 }],
    ]),
    effectiveDate: "2026-12-28",
    changedByUserId: 4,
    source: "partner-table",
  });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], {
    commodityId: 7,
    unitPrice: "18000",
    tgsxPrice: "17000",
    partnerUnitPrice: "16500",
    effectiveDate: "2026-12-28",
    changedByUserId: 4,
    source: "partner-table",
  });
  assert.equal(rows[1].partnerUnitPrice, null);
  assert.equal(rows[1].unitPrice, "3000");
});

test("partner table write skips commodities that have no LTTP price yet", () => {
  const rows = historyRowsForPartnerTableWrite({
    partnerRows: [{ commodityId: 9, partnerUnitPrice: 1000 }],
    currentByCommodityId: new Map(),
    effectiveDate: "2026-12-28",
    changedByUserId: null,
    source: "partner-table",
  });
  assert.equal(rows.length, 0);
});

test("item or excel partner writes become partner-table rows", () => {
  const rows = partnerTableRowsFromPriceWrite([
    { commodityId: 7, partnerUnitPrice: 16500 },
    { commodityId: 8, partnerUnitPrice: null },
  ]);
  assert.deepEqual(rows, [
    { commodityId: 7, partnerUnitPrice: "16500" },
    { commodityId: 8, partnerUnitPrice: null },
  ]);
});
