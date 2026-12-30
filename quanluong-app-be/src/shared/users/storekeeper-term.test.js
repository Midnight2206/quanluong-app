import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  isLevel1Depth,
  resolveStorekeeperStartMonth,
  storekeeperTermCoversDate,
} from "./storekeeper-term.js";

test("first storekeeper of a unit starts at origin; later assignment keeps requested month", () => {
  assert.equal(
    resolveStorekeeperStartMonth({ hasHistory: false, requestedMonth: "2026-07" }),
    "2000-01",
  );
  assert.equal(
    resolveStorekeeperStartMonth({ hasHistory: true, requestedMonth: "2026-07" }),
    "2026-07",
  );
});

test("level-1 depth accepts only 0 or \"0\"", () => {
  assert.equal(isLevel1Depth(0), true);
  assert.equal(isLevel1Depth("0"), true);
  assert.equal(isLevel1Depth(" 0 "), true);
  assert.equal(isLevel1Depth(1), false);
  assert.equal(isLevel1Depth("1"), false);
  assert.equal(isLevel1Depth(null), false);
  assert.equal(isLevel1Depth(false), false);
});

test("closed storekeeper term covers months through endDate inclusive", () => {
  const row = { startDate: "2000-01-01", endDate: "2026-06-01" };
  assert.equal(storekeeperTermCoversDate(row, "2026-06-01"), true);
  assert.equal(storekeeperTermCoversDate(row, "2026-07-01"), false);
});

test("migration is additive: storekeeper table and Profile backfill, no DROP/DELETE", () => {
  const sql = readFileSync(
    new URL(
      "../../../prisma/migrations/20261230120000_storekeeper_term_profile_backfill/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(sql, /CREATE TABLE `LttpWarehouseStorekeeperTerm`/);
  assert.match(sql, /INSERT INTO `Profile`/);
  assert.match(sql, /u\.`username`/);
  assert.doesNotMatch(sql, /^\s*DROP\b/im);
  assert.doesNotMatch(sql, /^\s*DELETE\b/im);
});
