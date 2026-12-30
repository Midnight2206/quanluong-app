import assert from "node:assert/strict";
import test from "node:test";
import {
  ORIGIN_EFFECTIVE_DATE,
  firstOfMonthDate,
  originYearMonth,
  parseYearMonth,
  previousYearMonth,
  resolveUnitIdAtDate,
} from "./user-unit-term.js";

test("parseYearMonth accepts YYYY-MM and rejects other shapes", () => {
  assert.equal(parseYearMonth("2026-01"), "2026-01");
  assert.equal(parseYearMonth("2026-13"), null);
  assert.equal(parseYearMonth("2026-1"), null);
  assert.equal(parseYearMonth("2026-01-01"), null);
});

test("month milestone starts on day 01 — before that date keeps previous unit", () => {
  const terms = [
    { unitId: 10, effectiveDate: "2026-01-01" },
    { unitId: 20, effectiveDate: "2026-03-01" },
  ];
  assert.equal(resolveUnitIdAtDate(terms, "2026-02-28"), 10);
  assert.equal(resolveUnitIdAtDate(terms, "2026-03-01"), 20);
  assert.equal(resolveUnitIdAtDate(terms, "2026-03-15"), 20);
  assert.equal(resolveUnitIdAtDate(terms, "2025-12-31"), null);
});

test("firstOfMonthDate is always day 01 UTC", () => {
  assert.equal(firstOfMonthDate("2026-04").toISOString().slice(0, 10), "2026-04-01");
});

test("previousYearMonth rolls January back to December", () => {
  assert.equal(previousYearMonth("2026-07"), "2026-06");
  assert.equal(previousYearMonth("2026-01"), "2025-12");
  assert.equal(previousYearMonth("bad"), null);
});

test("origin term is fixed 2000-01-01 so slips before account creation still resolve", () => {
  assert.equal(ORIGIN_EFFECTIVE_DATE, "2000-01-01");
  assert.equal(originYearMonth(), "2000-01");
  const terms = [{ unitId: 10, effectiveDate: ORIGIN_EFFECTIVE_DATE }];
  assert.equal(resolveUnitIdAtDate(terms, "1999-12-31"), null);
  assert.equal(resolveUnitIdAtDate(terms, "2000-01-01"), 10);
  assert.equal(resolveUnitIdAtDate(terms, "2024-06-15"), 10);
});

