import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";
process.env.JWT_ACCESS_SECRET ||= "test-secret-test-secret-test-secret";
process.env.SESSION_SECRET ||= "test-session-test-session-test-session";

const { confirmLttpPriceExcelImport, previewLttpPriceExcelImport } = await import(
  "./lttp-excel-import.service.js"
);

async function sampleFile() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("BangGia");
  ws.addRow(["Mã", "Tên", "DVT", "Tên nhóm", "Tỷ lệ QĐ", "Đơn giá", "Giá TGSX", "Giá đối tác"]);
  ws.addRow(["GAO", "Gạo mới", "bao", "Khác", "", 15000, 14000, 16000]);
  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  return {
    originalname: "bang-gia.xlsx",
    mimetype: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer,
    size: buffer.length,
  };
}

function fakeDb({ writes }) {
  const existing = {
    id: 5,
    unitId: 1,
    code: "GAO",
    name: "Gạo tẻ",
    measureUnit: "kg",
    groupId: 9,
    conversionRate: null,
  };
  return {
    lttpFoodGroup: {
      findMany: async () => [{ id: 9, code: "other", name: "Khác", isActive: true, sortOrder: 1 }],
    },
    lttpCommodity: {
      findMany: async () => [existing],
      create: async () => {
        writes.push("create-commodity");
        return existing;
      },
      update: async () => {
        writes.push("update-commodity");
        return existing;
      },
    },
    lttpCommodityPriceHistory: {
      createMany: async () => writes.push("history"),
      findMany: async () => [
        {
          id: 1,
          commodityId: 5,
          unitPrice: 10000,
          tgsxPrice: 9000,
          partnerUnitPrice: 9500,
          effectiveDate: new Date("2026-12-01T00:00:00.000Z"),
          createdAt: new Date("2026-12-01T00:00:00.000Z"),
        },
      ],
    },
    lttpPriceTable: {
      upsert: async () => {
        writes.push("price-table");
        return { id: 77 };
      },
    },
    lttpPriceRow: {
      deleteMany: async () => writes.push("delete-rows"),
      createMany: async () => writes.push("create-rows"),
    },
    lttpPartnerPriceTable: {
      upsert: async () => {
        writes.push("partner-table");
        return { id: 88 };
      },
    },
    lttpPartnerPriceRow: {
      deleteMany: async () => writes.push("delete-partner-rows"),
      createMany: async () => writes.push("create-partner-rows"),
    },
    $transaction: async (fn) => fn(fakeDb({ writes })),
  };
}

const scope = { allowed: true };
const dataScope = { logicalUnitId: 1, storageUnitId: 1 };
const actor = { id: 3, type: { name: "admin" }, unit: { depth: 0 } };

test("preview reads Excel and does not write the database", async () => {
  const writes = [];
  const file = await sampleFile();
  const preview = await previewLttpPriceExcelImport(
    {
      file,
      unitId: 1,
      effectiveDate: "2026-12-28",
      actor,
    },
    scope,
    [1],
    dataScope,
    { db: fakeDb({ writes }), skipScopeAssert: true },
  );
  assert.equal(writes.length, 0);
  assert.equal(preview.existingCount, 1);
  assert.equal(preview.newCount, 0);
  assert.equal(preview.items[0].name, "Gạo tẻ");
  assert.equal(preview.priceChanges.length >= 1, true);
});

test("confirm writes prices and still does not update existing commodity fields", async () => {
  const writes = [];
  const file = await sampleFile();
  const result = await confirmLttpPriceExcelImport(
    {
      file,
      unitId: 1,
      effectiveDate: "2026-12-28",
      confirmOverwrite: true,
      actor,
    },
    scope,
    [1],
    dataScope,
    { db: fakeDb({ writes }), skipScopeAssert: true },
  );
  assert.equal(writes.includes("update-commodity"), false);
  assert.equal(writes.includes("create-commodity"), false);
  assert.equal(writes.includes("price-table"), true);
  assert.equal(result.changedCount >= 1, true);
});
