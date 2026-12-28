import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { AppError } from "../../errors/app-error.js";
import { parseLttpPriceExcelBuffer } from "./lttp-excel-parse.js";

async function workbookBuffer(rows, extraSheets = 0) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("BangGia");
  for (const row of rows) {
    ws.addRow(row);
  }
  for (let i = 0; i < extraSheets; i += 1) {
    const other = wb.addWorksheet(`Other${i}`);
    other.addRow(["Mã", "Đơn giá"]);
    other.addRow(["SKIP", 1]);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

test("reads only the first sheet and maps partner price column", async () => {
  const buffer = await workbookBuffer(
    [
      ["Mã", "Tên", "DVT", "Tên nhóm", "Tỷ lệ QĐ", "Đơn giá", "Giá TGSX", "Giá đối tác"],
      ["GAO", "Gạo", "kg", "Khác", "", 1000, 900, 1100],
    ],
    1,
  );
  const parsed = await parseLttpPriceExcelBuffer(buffer);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].code, "GAO");
  assert.equal(parsed.items[0].partnerUnitPrice, 1100);
  assert.equal(parsed.hasPartnerColumn, true);
});

test("caps data rows at 3000", async () => {
  const rows = [["Mã", "Tên", "DVT", "Đơn giá"]];
  for (let i = 0; i < 3001; i += 1) {
    rows.push([`C${i}`, `T${i}`, "kg", 1]);
  }
  const buffer = await workbookBuffer(rows);
  await assert.rejects(
    () => parseLttpPriceExcelBuffer(buffer),
    (err) => err instanceof AppError && err.statusCode === 400 && /3000/.test(err.message),
  );
});

test("sanitizes formula-like names before returning rows", async () => {
  const buffer = await workbookBuffer([
    ["Mã", "Tên", "DVT", "Đơn giá"],
    ["GAO", "=CMD()", "kg", 1000],
  ]);
  const parsed = await parseLttpPriceExcelBuffer(buffer);
  assert.equal(parsed.items[0].name.startsWith("'="), true);
});
