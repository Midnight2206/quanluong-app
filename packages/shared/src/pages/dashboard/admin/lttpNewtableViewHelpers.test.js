import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildNewtableViewRows,
  defaultNewtableViewDate,
  newtableViewPriceColumns,
} from "./lttpNewtableViewHelpers.js";

test("default view date is the local calendar day, not UTC", () => {
  const localMorning = new Date(2026, 11, 28, 0, 30, 0);
  assert.equal(defaultNewtableViewDate(localMorning), "2026-12-28");
  const localEvening = new Date(2026, 11, 28, 23, 45, 0);
  assert.equal(defaultNewtableViewDate(localEvening), "2026-12-28");
});

test("price columns follow partner-price permission", () => {
  assert.deepEqual(newtableViewPriceColumns(false), [
    { key: "unitPrice", label: "Giá thị trường" },
    { key: "tgsxPrice", label: "Giá TGSX" },
  ]);
  assert.deepEqual(newtableViewPriceColumns(true), [
    { key: "unitPrice", label: "Giá thị trường" },
    { key: "tgsxPrice", label: "Giá TGSX" },
    { key: "partnerUnitPrice", label: "Giá đối tác" },
  ]);
});

test("view rows join commodity identity with effective prices and keep partner only when allowed", () => {
  const commodities = [
    {
      id: 1,
      code: "GAO01",
      name: "Gạo tẻ",
      measureUnit: "kg",
      isActive: true,
      groupId: 2,
      group: { id: 2, code: "BOT", name: "Bột đường" },
      conversionRate: 1.2,
      defaultLttpSupplier: { id: 8, name: "NCC A" },
    },
    {
      id: 2,
      code: "MUOI",
      name: "Muối",
      measureUnit: "kg",
      isActive: false,
      groupId: 2,
    },
  ];
  const items = [
    {
      commodity: { id: 1, code: "GAO01", name: "Gạo tẻ", measureUnit: "kg" },
      unitPrice: 18000,
      tgsxPrice: 17000,
      partnerUnitPrice: 17500,
    },
  ];
  const rows = buildNewtableViewRows({
    commodities,
    items,
    filters: { groupId: "", supplierId: "", name: "", code: "" },
    canPartner: true,
  });
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], {
    commodityId: 1,
    code: "GAO01",
    name: "Gạo tẻ",
    measureUnit: "kg",
    groupName: "Bột đường",
    defaultSupplierName: "NCC A",
    conversionRate: 1.2,
    unitPrice: 18000,
    tgsxPrice: 17000,
    partnerUnitPrice: 17500,
  });

  const hidden = buildNewtableViewRows({
    commodities,
    items,
    filters: { groupId: "", supplierId: "", name: "", code: "" },
    canPartner: false,
  });
  assert.equal(hidden[0].partnerUnitPrice, undefined);
  assert.equal(hidden[0].unitPrice, 18000);
  assert.equal(hidden[0].tgsxPrice, 17000);
});

test("view rows expose group, default supplier, and conversion rate for display", () => {
  const fromList = buildNewtableViewRows({
    commodities: [
      {
        id: 1,
        code: "GAO01",
        name: "Gạo tẻ",
        measureUnit: "kg",
        isActive: true,
        group: { id: 2, name: "Gạo" },
        conversionRate: 0,
        defaultLttpSupplier: { id: 8, name: "NCC A" },
      },
      {
        id: 4,
        code: "KHAC",
        name: "Khác",
        measureUnit: "kg",
        isActive: true,
        group: null,
        conversionRate: null,
        defaultLttpSupplier: null,
      },
    ],
    items: [],
    filters: { groupId: "", supplierId: "", name: "", code: "" },
    canPartner: false,
  });
  assert.equal(fromList[0].groupName, "Gạo");
  assert.equal(fromList[0].defaultSupplierName, "NCC A");
  assert.equal(fromList[0].conversionRate, 0);
  assert.equal(fromList[1].groupName, "");
  assert.equal(fromList[1].defaultSupplierName, "");
  assert.equal(fromList[1].conversionRate, null);

  const fromItems = buildNewtableViewRows({
    commodities: [],
    items: [
      {
        commodity: {
          id: 9,
          code: "MUOI",
          name: "Muối",
          measureUnit: "kg",
          group: { id: 3, name: "Gia vị" },
          conversionRate: 1.5,
          defaultLttpSupplier: { id: 2, name: "NCC B" },
        },
        unitPrice: 3000,
        tgsxPrice: 2800,
      },
    ],
    filters: { groupId: "", supplierId: "", name: "", code: "" },
    canPartner: false,
  });
  assert.equal(fromItems[0].groupName, "Gia vị");
  assert.equal(fromItems[0].defaultSupplierName, "NCC B");
  assert.equal(fromItems[0].conversionRate, 1.5);
});

test("missing partner and TGSX prices stay null so the board can show a dash", () => {
  const rows = buildNewtableViewRows({
    commodities: [{ id: 1, code: "GAO01", name: "Gạo tẻ", measureUnit: "kg", isActive: true }],
    items: [{ commodity: { id: 1 }, unitPrice: 18000, tgsxPrice: null, partnerUnitPrice: null }],
    filters: { groupId: "", supplierId: "", name: "", code: "" },
    canPartner: true,
  });
  assert.equal(rows[0].partnerUnitPrice, null);
  assert.notEqual(rows[0].partnerUnitPrice, 0);
  assert.equal(rows[0].tgsxPrice, null);
  const view = readFileSync(new URL("./LttpNewtableView.jsx", import.meta.url), "utf8");
  assert.match(view, /row\[col\.key\] == null \? "—" : formatVnd\(row\[col\.key\]\)/);
});

test("empty filters still list active commodities; name filter narrows the table", () => {
  const commodities = [
    { id: 1, code: "GAO01", name: "Gạo tẻ", measureUnit: "kg", isActive: true, groupId: 2 },
    { id: 3, code: "BOTMI", name: "Bột mì", measureUnit: "kg", isActive: true, groupId: 4 },
  ];
  const items = [
    { commodity: { id: 1 }, unitPrice: 1, tgsxPrice: 1, partnerUnitPrice: 1 },
    { commodity: { id: 3 }, unitPrice: 2, tgsxPrice: 2, partnerUnitPrice: 2 },
  ];
  const all = buildNewtableViewRows({
    commodities,
    items,
    filters: { groupId: "", supplierId: "", name: "", code: "" },
    canPartner: false,
  });
  assert.deepEqual(
    all.map((row) => row.code),
    ["GAO01", "BOTMI"],
  );
  const named = buildNewtableViewRows({
    commodities,
    items,
    filters: { groupId: "", supplierId: "", name: "gạo", code: "" },
    canPartner: false,
  });
  assert.deepEqual(
    named.map((row) => row.code),
    ["GAO01"],
  );
});

test("newtable page is view-only: one date, no save grid, date opts out of yellow marks", () => {
  const panel = readFileSync(new URL("./AdminLttpPanel.jsx", import.meta.url), "utf8");
  const view = readFileSync(new URL("./LttpNewtableView.jsx", import.meta.url), "utf8");
  const source = `${panel}\n${view}`;
  assert.match(source, /id="lttp-newtable-view-date"/);
  assert.match(source, /data-ui-preference=["']true["']/);
  assert.doesNotMatch(source, /Ngày tham chiếu/);
  assert.doesNotMatch(source, /Lấy theo ngày áp dụng/);
  assert.doesNotMatch(source, /Theo ngày tham chiếu/);
  assert.doesNotMatch(source, /Lưu bảng giá/);
  assert.doesNotMatch(source, /Đơn giá mới \(VNĐ\)/);
  assert.doesNotMatch(source, /TGSX mới \(VNĐ\)/);
  const commoditiesAt = panel.indexOf('sub === "commodities"');
  const importAt = panel.indexOf('sub === "import"');
  assert.ok(commoditiesAt >= 0, "commodities block missing");
  assert.ok(importAt > commoditiesAt, "import block missing after commodities");
  const commoditiesBlock = panel.slice(commoditiesAt, importAt);
  assert.doesNotMatch(commoditiesBlock, /Ngày áp dụng/);
  assert.doesNotMatch(commoditiesBlock, /Ghi chú/);
  assert.match(commoditiesBlock, /LttpNewtableView/);
  assert.doesNotMatch(panel, /sub === "newtable"/);
  assert.match(view, /Đơn vị tính|ĐVT/);
  assert.match(view, /LttpCommodityNameLink/);
  assert.match(view, /canSeeLttpPartnerPrice|canPartner/);
  assert.match(view, /id="lttp-newtable-group"/);
  assert.match(view, /id="lttp-newtable-view-date"/);
  const tableAtHeader = view.indexOf("<thead");
  assert.ok(tableAtHeader >= 0, "newtable thead missing");
  const headerBlock = view.slice(tableAtHeader, view.indexOf("</thead>"));
  assert.match(headerBlock, />Mã</);
  assert.match(headerBlock, />Tên</);
  assert.match(headerBlock, />Đơn vị tính</);
  assert.match(headerBlock, />Nhóm</);
  assert.match(headerBlock, />Đối tác mặc định</);
  assert.match(headerBlock, />Tỷ lệ quy đổi</);
  assert.match(view, /row\.groupName \|\| "—"/);
  assert.match(view, /row\.defaultSupplierName \|\| "—"/);
  assert.match(view, /row\.conversionRate \?\? "—"/);
  assert.doesNotMatch(view, /<input[^>]*conversionRate/);
  assert.match(view, /StickyResponsiveTable/);
  assert.match(view, /min-w-\[/);
  const searchAt = view.indexOf("<search");
  const tableAt = view.indexOf("<StickyResponsiveTable");
  assert.ok(searchAt >= 0 && tableAt > searchAt, "newtable search missing");
  const searchBlock = view.slice(searchAt, tableAt);
  assert.match(searchBlock, /data-ui-preference=["']true["']/);
  assert.match(searchBlock, /lttp-newtable-view-date/);
});
