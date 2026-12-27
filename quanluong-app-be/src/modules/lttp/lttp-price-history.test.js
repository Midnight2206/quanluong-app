import assert from "node:assert/strict";
import test from "node:test";
import {
  findDateConflicts,
  pickPriceAsOf,
  previousRange,
  winnersByCommodity,
} from "./lttp-price-history.js";

const rows = [
  { id: 1, commodityId: 7, effectiveDate: "1970-01-01", createdAt: "2026-01-01T00:00:00.000Z", unitPrice: 10 },
  { id: 2, commodityId: 7, effectiveDate: "2026-03-01", createdAt: "2026-03-01T00:00:00.000Z", unitPrice: 12 },
  { id: 3, commodityId: 7, effectiveDate: "2026-03-01", createdAt: "2026-03-02T00:00:00.000Z", unitPrice: 13 },
  { id: 4, commodityId: 7, effectiveDate: "2026-03-01", createdAt: "2026-03-02T00:00:00.000Z", unitPrice: 14 },
  { id: 5, commodityId: 8, effectiveDate: "2026-04-01", createdAt: "2026-04-01T00:00:00.000Z", unitPrice: 20 },
];

test("lookup uses latest effectiveDate on or before the date", () => {
  assert.equal(pickPriceAsOf(rows.filter((r) => r.commodityId === 7), "2026-02-01").unitPrice, 10);
  assert.equal(pickPriceAsOf(rows.filter((r) => r.commodityId === 7), "2026-03-01").unitPrice, 14);
  assert.equal(pickPriceAsOf(rows.filter((r) => r.commodityId === 8), "2026-03-15"), null);
});

test("same-day tie-break prefers later createdAt then higher id", () => {
  const winner = pickPriceAsOf(rows.filter((r) => r.commodityId === 7), "2026-06-01");
  assert.equal(winner.id, 4);
  assert.equal(winner.unitPrice, 14);
});

test("winners are independent per item", () => {
  const map = winnersByCommodity(rows, "2026-04-01");
  assert.equal(map.get(7).unitPrice, 14);
  assert.equal(map.get(8).unitPrice, 20);
});

test("previous range ends the day before the next change", () => {
  const history = rows.filter((r) => r.commodityId === 7 && r.id !== 3 && r.id !== 4);
  const range = previousRange(history, history[0]);
  assert.equal(range.from, "1970-01-01");
  assert.equal(range.to, "2026-02-28");
  assert.equal(range.price, 10);
});

test("duplicate effective date lists each conflicting item once", async () => {
  const db = {
    lttpCommodityPriceHistory: {
      findMany: async () => [
        { commodityId: 7, effectiveDate: "2026-03-01", unitPrice: 14, commodity: { code: "GAO", name: "Gạo" } },
        { commodityId: 7, effectiveDate: "2026-03-01", unitPrice: 13, commodity: { code: "GAO", name: "Gạo" } },
      ],
    },
  };
  const conflicts = await findDateConflicts(db, {
    commodityIds: [7],
    effectiveDate: new Date("2026-03-01T00:00:00.000Z"),
  });
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].code, "GAO");
});

test("confirmed overwrite keeps the later row as the price for that date", () => {
  const rows = [
    { id: 1, commodityId: 7, effectiveDate: "2026-12-10", createdAt: "2026-12-10T01:00:00.000Z", unitPrice: 12 },
    { id: 2, commodityId: 7, effectiveDate: "2026-12-10", createdAt: "2026-12-10T02:00:00.000Z", unitPrice: 15 },
  ];
  assert.equal(pickPriceAsOf(rows, "2026-12-10").unitPrice, 15);
});
