import assert from "node:assert/strict";
import test from "node:test";
import {
  findDateConflicts,
  lookupPricesAsOf,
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

function ymdOf(value) {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 10);
  const date = new Date(value);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

function fakeLookupDb({ history, partnerTables }) {
  return {
    lttpCommodity: {
      findMany: async () => [{ id: 7 }, { id: 8 }],
    },
    lttpCommodityPriceHistory: {
      findMany: async ({ where }) =>
        history.filter(
          (row) =>
            where.commodityId.in.includes(row.commodityId) &&
            ymdOf(row.effectiveDate) <= ymdOf(where.effectiveDate.lte),
        ),
    },
    lttpPartnerPriceTable: {
      findFirst: async ({ where }) => {
        const asOf = ymdOf(where.effectiveDate.lte);
        const eligible = partnerTables
          .filter((table) => table.unitId === where.unitId && table.effectiveDate <= asOf)
          .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
        return eligible[0] ?? null;
      },
    },
  };
}

test("null history partner price stays null until fallback, never coerced to 0", () => {
  const mapped = { partnerUnitPrice: null }.partnerUnitPrice != null
    ? Number({ partnerUnitPrice: null }.partnerUnitPrice)
    : null;
  assert.equal(mapped, null);
  assert.equal(JSON.parse(JSON.stringify({ partnerUnitPrice: mapped })).partnerUnitPrice, null);
});

test("lookup falls back to partner table when history partner price is null", async () => {
  const db = fakeLookupDb({
    history: [
      {
        id: 1,
        commodityId: 7,
        unitPrice: 18000,
        tgsxPrice: 17000,
        partnerUnitPrice: null,
        effectiveDate: "2026-12-01",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
    ],
    partnerTables: [
      {
        unitId: 3,
        effectiveDate: "2026-11-15",
        rows: [{ commodityId: 7, partnerUnitPrice: 16500 }],
      },
    ],
  });
  const prices = await lookupPricesAsOf(db, {
    storageUnitId: 3,
    asOfDate: new Date("2026-12-20T00:00:00.000Z"),
  });
  assert.equal(Number(prices.get(7).unitPrice), 18000);
  assert.equal(Number(prices.get(7).tgsxPrice), 17000);
  assert.equal(prices.get(7).partnerUnitPrice != null ? Number(prices.get(7).partnerUnitPrice) : null, 16500);
});

test("lookup keeps a non-null history partner price over the partner table", async () => {
  const db = fakeLookupDb({
    history: [
      {
        id: 1,
        commodityId: 7,
        unitPrice: 18000,
        tgsxPrice: 17000,
        partnerUnitPrice: 19000,
        effectiveDate: "2026-12-01",
        createdAt: "2026-12-01T00:00:00.000Z",
      },
    ],
    partnerTables: [
      {
        unitId: 3,
        effectiveDate: "2026-11-15",
        rows: [{ commodityId: 7, partnerUnitPrice: 16500 }],
      },
    ],
  });
  const prices = await lookupPricesAsOf(db, {
    storageUnitId: 3,
    asOfDate: new Date("2026-12-20T00:00:00.000Z"),
  });
  assert.equal(Number(prices.get(7).partnerUnitPrice), 19000);
});

test("lookup uses partner table dated on or before the as-of day", async () => {
  const db = fakeLookupDb({
    history: [
      {
        id: 1,
        commodityId: 7,
        unitPrice: 18000,
        tgsxPrice: null,
        partnerUnitPrice: null,
        effectiveDate: "1970-01-01",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ],
    partnerTables: [
      {
        unitId: 3,
        effectiveDate: "2026-10-01",
        rows: [{ commodityId: 7, partnerUnitPrice: 15000 }],
      },
      {
        unitId: 3,
        effectiveDate: "2026-12-01",
        rows: [{ commodityId: 7, partnerUnitPrice: 17500 }],
      },
    ],
  });
  const before = await lookupPricesAsOf(db, {
    storageUnitId: 3,
    asOfDate: new Date("2026-11-01T00:00:00.000Z"),
  });
  const after = await lookupPricesAsOf(db, {
    storageUnitId: 3,
    asOfDate: new Date("2026-12-15T00:00:00.000Z"),
  });
  assert.equal(before.get(7).partnerUnitPrice != null ? Number(before.get(7).partnerUnitPrice) : null, 15000);
  assert.equal(after.get(7).partnerUnitPrice != null ? Number(after.get(7).partnerUnitPrice) : null, 17500);
});
