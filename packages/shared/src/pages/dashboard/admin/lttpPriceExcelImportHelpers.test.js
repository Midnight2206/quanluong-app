import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  LTTP_EXCEL_ACCEPT,
  describeLttpExcelFileChoice,
  filterLttpExcelPreviewItems,
  lttpExcelImportStatusLabel,
  lttpExcelPreviewRowStatus,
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
  assert.match(panel, /listVisibleLttpDashboardSubtabs/);
  const subtabs = readFileSync(new URL("../lttpDashboardSubtabs.js", import.meta.url), "utf8");
  assert.match(subtabs, /id: "import"/);
  assert.match(ui, /accept=\{LTTP_EXCEL_ACCEPT\}|accept=".xlsx"/);
  assert.match(ui, /Xác nhận lưu/);
  assert.doesNotMatch(ui, /accept="\.xlsx,\.xls"/);
});

test("preview badges distinguish new, price-change, and unchanged rows", () => {
  const priceChanges = [{ code: "GAO" }, { code: "MUOI" }];
  assert.equal(lttpExcelPreviewRowStatus({ action: "create", code: "MUOI" }, priceChanges), "Mới");
  assert.equal(lttpExcelPreviewRowStatus({ action: "update-price", code: "GAO" }, priceChanges), "Đổi giá");
  assert.equal(lttpExcelPreviewRowStatus({ action: "update-price", code: "DUONG" }, priceChanges), "Cũ");
});

test("preview filters and search stay client-side by status, code, or name", () => {
  const items = [
    { action: "create", code: "MUOI", name: "Muối i-ốt" },
    { action: "update-price", code: "GAO", name: "Gạo tẻ" },
    { action: "update-price", code: "DUONG", name: "Đường kính" },
  ];
  const priceChanges = [{ code: "GAO" }, { code: "MUOI" }];
  assert.deepEqual(
    filterLttpExcelPreviewItems(items, { filter: "new", priceChanges }).map((row) => row.code),
    ["MUOI"],
  );
  assert.deepEqual(
    filterLttpExcelPreviewItems(items, { filter: "changed", priceChanges }).map((row) => row.code),
    ["GAO"],
  );
  assert.deepEqual(
    filterLttpExcelPreviewItems(items, { filter: "old", priceChanges }).map((row) => row.code),
    ["DUONG"],
  );
  assert.deepEqual(
    filterLttpExcelPreviewItems(items, { filter: "all", query: "gạo", priceChanges }).map((row) => row.code),
    ["GAO"],
  );
  assert.deepEqual(
    filterLttpExcelPreviewItems(items, { filter: "all", query: "đường", priceChanges }).map((row) => row.code),
    ["DUONG"],
  );
});

test("import layout is two columns, drops the note field, and keeps confirm gated", () => {
  const ui = readFileSync(new URL("./LttpPriceExcelImport.jsx", import.meta.url), "utf8");
  assert.match(ui, /lg:grid-cols-\[360px_minmax\(0,1fr\)\]/);
  assert.doesNotMatch(ui, /max-w-3xl/);
  assert.doesNotMatch(ui, /Ghi chú/);
  assert.match(ui, /note:\s*null/);
  assert.match(ui, /Chọn file \.xlsx/);
  assert.match(ui, /Chưa có dữ liệu xem trước/);
  assert.match(ui, /Tên mặt hàng/);
  assert.match(ui, /validCount > 0 && preview\.problemCount === 0 && !saving/);
  assert.match(ui, /fileInputRef\.current\?\.click\(\)/);
  assert.match(ui, /max-lg:min-h-11/);
});

test("preview table grows with the page and keeps horizontal scroll only", () => {
  const ui = readFileSync(new URL("./LttpPriceExcelImport.jsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("./AdminLttpPanel.jsx", import.meta.url), "utf8");
  const previewFrame = ui.match(
    /<div\s+className="[^"]*"\s+role="region"\s+aria-label="Xem trước nhập Excel"[\s\S]*?<\/table>/,
  )?.[0];
  assert.ok(previewFrame, "preview table frame is present");
  assert.match(ui, /lg:sticky/);
  assert.match(ui, /lg:top-4/);
  assert.match(previewFrame, /overflow-x-auto/);
  assert.doesNotMatch(previewFrame, /max-h-\[min\(70dvh,38rem\)\]/);
  assert.doesNotMatch(previewFrame, /overflow-auto/);
  assert.doesNotMatch(previewFrame, /overscroll-contain/);
  assert.doesNotMatch(previewFrame, /data-local-scroll="true"/);
  assert.doesNotMatch(ui, /className="[^"]*lg:sticky[^"]*overflow-hidden/);
  const importAt = panel.indexOf('sub === "import"');
  assert.ok(importAt >= 0);
  const importSlice = panel.slice(Math.max(0, importAt - 400), importAt + 200);
  assert.doesNotMatch(importSlice, /overflow-hidden/);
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
