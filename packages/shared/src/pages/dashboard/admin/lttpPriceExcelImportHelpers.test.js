import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  LTTP_EXCEL_ACCEPT,
  describeLttpExcelFileChoice,
  lttpExcelImportStatusLabel,
} from "./lttpPriceExcelImportHelpers.js";
import { canSeeLttpPartnerPrice } from "./lttpNewtableFilters.js";

test("file input only accepts .xlsx", () => {
  assert.equal(LTTP_EXCEL_ACCEPT, ".xlsx");
});

test("choosing .xls or another format returns a clear save-as-xlsx error", () => {
  const xls = describeLttpExcelFileChoice({ name: "bang-gia.xls", size: 10 });
  assert.equal(xls.ok, false);
  assert.match(xls.message, /xlsx/i);
  const csv = describeLttpExcelFileChoice({ name: "bang-gia.csv", size: 10 });
  assert.equal(csv.ok, false);
  const ok = describeLttpExcelFileChoice({ name: "bang-gia.xlsx", size: 2048 });
  assert.equal(ok.ok, true);
});

test("status labels cover upload, parse, done, and error", () => {
  assert.equal(lttpExcelImportStatusLabel("sending"), "Đang gửi file");
  assert.equal(lttpExcelImportStatusLabel("reading"), "Đang đọc dữ liệu");
  assert.equal(lttpExcelImportStatusLabel("done"), "Đã đọc xong");
  assert.equal(lttpExcelImportStatusLabel("error"), "Lỗi file");
});

test("Nhập Excel tab is limited to the same level-1 rule as partner price", () => {
  assert.equal(canSeeLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: 0 } }), true);
  assert.equal(canSeeLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: 1 } }), false);
  assert.equal(canSeeLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: null } }), false);
  const panel = readFileSync(new URL("./AdminLttpPanel.jsx", import.meta.url), "utf8");
  const ui = readFileSync(new URL("./LttpPriceExcelImport.jsx", import.meta.url), "utf8");
  assert.match(panel, /canSeeLttpPartnerPrice/);
  assert.match(panel, /id: "import"/);
  assert.match(ui, /accept=\{LTTP_EXCEL_ACCEPT\}|accept=".xlsx"/);
  assert.match(ui, /Xác nhận lưu/);
  assert.doesNotMatch(ui, /accept="\.xlsx,\.xls"/);
});

test("price-change dialog close form is not nested in the import form", () => {
  const ui = readFileSync(new URL("./LttpPriceExcelImport.jsx", import.meta.url), "utf8");
  const tagRe = /<\/?form\b[^>]*>/gis;
  let depth = 0;
  const nested = [];
  for (const match of ui.matchAll(tagRe)) {
    if (match[0].startsWith("</")) {
      depth -= 1;
    } else {
      if (depth > 0) nested.push(match[0]);
      depth += 1;
    }
  }
  assert.equal(depth, 0);
  assert.deepEqual(nested, []);
  assert.match(ui, /<form method="dialog"/);
});
