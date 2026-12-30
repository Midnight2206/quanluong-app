import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(here, "../../../prisma/migrations");
const socket = process.env.MYSQL_SOCKET || "/var/run/mysqld/mysqld.sock";
const dbName = "quanluong_partner_backfill";

function mariadb(sql, database = dbName) {
  return execFileSync(
    "mariadb",
    ["--socket", socket, "-u", "ql", "-pqltest", "-N", "-B", database, "-e", sql],
    { encoding: "utf8" },
  ).trim();
}

function mariadbAdmin(sql) {
  execFileSync("sudo", ["mariadb", "--socket", socket, "-e", sql], { encoding: "utf8" });
}

function applySqlFile(filePath) {
  execFileSync(
    "mariadb",
    ["--socket", socket, "-u", "ql", "-pqltest", dbName],
    { encoding: "utf8", input: readFileSync(filePath, "utf8") },
  );
}

function migrationDirs() {
  return readdirSync(migrationsDir)
    .filter((name) => /^\d+_/.test(name))
    .sort();
}

function findBackfillMigration() {
  const dirs = migrationDirs();
  const match = dirs.find((name) => name.includes("partner_price_history_backfill"));
  assert.ok(match, "missing partner price history backfill migration");
  assert.equal(match, "20261230140000_partner_price_history_backfill");
  const storekeeper = dirs.find((name) => name.includes("storekeeper_term_profile_backfill"));
  assert.ok(storekeeper, "missing storekeeper migration from main");
  assert.ok(match > storekeeper, "partner backfill must run after storekeeper migration");
  return join(migrationsDir, match, "migration.sql");
}

function resetSchema() {
  mariadbAdmin(
    `DROP DATABASE IF EXISTS ${dbName}; CREATE DATABASE ${dbName} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL ON ${dbName}.* TO 'ql'@'localhost'; FLUSH PRIVILEGES;`,
  );
  for (const dir of migrationDirs()) {
    if (dir.includes("partner_price_history_backfill")) continue;
    applySqlFile(join(migrationsDir, dir, "migration.sql"));
  }
}

function seedProductionLikeRows() {
  mariadb(`
    INSERT INTO Unit (id, parentId, path, depth, name, description, isActive, createdAt, updatedAt)
    VALUES (1, NULL, '1', 0, 'Kho cap 1', NULL, 1, NOW(3), NOW(3));
    INSERT INTO LrtpCommodity (id, unitId, groupId, code, name, measureUnit, conversionRate, isActive, createdAt, updatedAt)
    VALUES
      (7, 1, 1, 'GAO', 'Gao', 'kg', 1, 1, NOW(3), NOW(3)),
      (8, 1, 1, 'MUOI', 'Muoi', 'kg', 1, 1, NOW(3), NOW(3));
    INSERT INTO LttpCommodityPriceHistory
      (commodityId, unitPrice, tgsxPrice, partnerUnitPrice, effectiveDate, changedByUserId, source, createdAt)
    VALUES
      (7, 18000, 17000, NULL, '1970-01-01', NULL, 'backfill-initial', '2026-12-27 00:00:00.000'),
      (7, 18500, 17200, NULL, '2026-12-10', NULL, 'backfill', '2026-12-27 00:00:00.000'),
      (8, 3000, NULL, 1111, '2026-12-10', NULL, 'manual', '2026-12-27 00:00:00.000');
    INSERT INTO LttpPartnerPriceTable (id, unitId, effectiveDate, note, createdAt, updatedAt)
    VALUES
      (1, 1, '2026-11-01', NULL, NOW(3), NOW(3)),
      (2, 1, '2026-12-15', NULL, NOW(3), NOW(3));
    INSERT INTO LttpPartnerPriceRow (priceTableId, commodityId, partnerUnitPrice, createdAt, updatedAt)
    VALUES
      (1, 7, 16000, NOW(3), NOW(3)),
      (2, 7, 17500, NOW(3), NOW(3)),
      (2, 8, 2900, NOW(3), NOW(3));
  `);
}

test("partner history backfill copies partner table prices and is safe to rerun", () => {
  resetSchema();
  seedProductionLikeRows();
  const before = Number(mariadb("SELECT COUNT(*) FROM LttpCommodityPriceHistory WHERE partnerUnitPrice IS NOT NULL"));
  assert.equal(before, 1);

  const sqlPath = findBackfillMigration();
  applySqlFile(sqlPath);
  applySqlFile(sqlPath);

  const gaoNov = mariadb(`
    SELECT partnerUnitPrice FROM LttpCommodityPriceHistory
    WHERE commodityId = 7 AND effectiveDate = '2026-11-01'
    ORDER BY id DESC LIMIT 1
  `);
  const gaoDec10 = mariadb(`
    SELECT partnerUnitPrice, unitPrice, tgsxPrice FROM LttpCommodityPriceHistory
    WHERE commodityId = 7 AND effectiveDate = '2026-12-10'
    ORDER BY id DESC LIMIT 1
  `);
  const gaoDec15 = mariadb(`
    SELECT partnerUnitPrice, unitPrice, tgsxPrice FROM LttpCommodityPriceHistory
    WHERE commodityId = 7 AND effectiveDate = '2026-12-15'
    ORDER BY id DESC LIMIT 1
  `);
  const muoiKept = mariadb(`
    SELECT partnerUnitPrice FROM LttpCommodityPriceHistory
    WHERE commodityId = 8 AND effectiveDate = '2026-12-10'
  `);
  const muoiDec15 = mariadb(`
    SELECT partnerUnitPrice, unitPrice FROM LttpCommodityPriceHistory
    WHERE commodityId = 8 AND effectiveDate = '2026-12-15'
    ORDER BY id DESC LIMIT 1
  `);
  const historyCount = Number(mariadb("SELECT COUNT(*) FROM LttpCommodityPriceHistory"));
  const partnerFilled = Number(
    mariadb("SELECT COUNT(*) FROM LttpCommodityPriceHistory WHERE partnerUnitPrice IS NOT NULL"),
  );

  assert.equal(gaoNov, "16000.00");
  assert.equal(gaoDec10, "16000.00\t18500.00\t17200.00");
  assert.equal(gaoDec15, "17500.00\t18500.00\t17200.00");
  assert.equal(muoiKept, "1111.00");
  assert.equal(muoiDec15, "2900.00\t3000.00");
  assert.equal(historyCount, 6);
  assert.ok(partnerFilled >= 5);

  const gaoAsOfNov = mariadb(`
    SELECT partnerUnitPrice, unitPrice FROM LttpCommodityPriceHistory
    WHERE commodityId = 7 AND effectiveDate <= '2026-11-15'
    ORDER BY effectiveDate DESC, createdAt DESC, id DESC
    LIMIT 1
  `);
  const gaoAsOfLateDec = mariadb(`
    SELECT partnerUnitPrice, unitPrice FROM LttpCommodityPriceHistory
    WHERE commodityId = 7 AND effectiveDate <= '2026-12-20'
    ORDER BY effectiveDate DESC, createdAt DESC, id DESC
    LIMIT 1
  `);
  assert.equal(gaoAsOfNov, "16000.00\t18000.00");
  assert.equal(gaoAsOfLateDec, "17500.00\t18500.00");

  applySqlFile(sqlPath);
  assert.equal(Number(mariadb("SELECT COUNT(*) FROM LttpCommodityPriceHistory")), historyCount);
  assert.equal(
    mariadb(`
      SELECT partnerUnitPrice FROM LttpCommodityPriceHistory
      WHERE commodityId = 8 AND effectiveDate = '2026-12-10'
    `),
    "1111.00",
  );
});
