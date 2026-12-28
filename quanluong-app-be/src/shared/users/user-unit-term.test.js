import assert from "node:assert/strict";
import test from "node:test";
import {
  firstOfMonthDate,
  parseYearMonth,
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
