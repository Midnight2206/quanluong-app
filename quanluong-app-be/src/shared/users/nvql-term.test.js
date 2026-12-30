import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { nvqlTermCoversDate, planNvqlTermsFromUnitHistory, resolveNvqlStartMonth } from "./nvql-term.js";

test("first NVQL of a unit starts at origin; later assignment keeps requested month", () => {
  assert.equal(
    resolveNvqlStartMonth({ hasHistory: false, requestedMonth: "2026-07", isTransfer: false }),
    "2000-01",
  );
  assert.equal(
    resolveNvqlStartMonth({ hasHistory: true, requestedMonth: "2026-07", isTransfer: false }),
    "2026-07",
  );
  assert.equal(
    resolveNvqlStartMonth({ hasHistory: false, requestedMonth: "2026-07", isTransfer: true }),
    "2026-07",
  );
});

test("closed term covers months through endDate inclusive", () => {
  const row = { startDate: "2000-01-01", endDate: "2026-06-01" };
  assert.equal(nvqlTermCoversDate(row, "2026-06-01"), true);
  assert.equal(nvqlTermCoversDate(row, "2026-07-01"), false);
});

test("backfill plans NVQL terms from UserUnitTerm without dropping history", () => {
  const planned = planNvqlTermsFromUnitHistory([
    { unitId: 20, effectiveDate: "2000-01-01", unitDepth: 1 },
    { unitId: 21, effectiveDate: "2026-04-01", unitDepth: 1 },
  ]);
  assert.deepEqual(planned, [
    { unitId: 20, startDate: "2000-01-01", endDate: "2026-03-01" },
    { unitId: 21, startDate: "2026-04-01", endDate: null },
  ]);
});

test("migration is additive and backfills current nvql from UserUnitTerm", () => {
  const sql = readFileSync(
    new URL("../../../prisma/migrations/20261230100000_nvql_term_history/migration.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /CREATE TABLE `NvqlTerm`/);
  assert.match(sql, /INSERT INTO `NvqlTerm`/);
  assert.match(sql, /UserUnitTerm/);
  assert.match(sql, /ty.`name` = 'nvql'/);
  const statements = sql.replace(/--.*$/gm, "");
  assert.doesNotMatch(statements, /^\s*DROP\b/im);
  assert.doesNotMatch(statements, /^\s*DELETE\b/im);
});
