import assert from "node:assert/strict";
import test from "node:test";
import { planLttpExcelImport } from "./lttp-excel-import-plan.js";

const groups = [
  { id: 1, code: "luong-thuc", name: "Lương thực" },
  { id: 9, code: "other", name: "Khác" },
];

test("existing codes only plan price updates and ignore Excel name/unit/group/conversion", () => {
  const plan = planLttpExcelImport({
    rows: [
      {
        rowNumber: 2,
        code: "GAO",
        name: "Tên bị đổi",
        measureUnit: "bao",
        groupName: "Khác",
        conversionRate: 99,
        unitPrice: 12000,
        tgsxPrice: 11000,
        partnerUnitPrice: 13000,
      },
    ],
    existingByCode: new Map([
      [
        "GAO",
        {
          id: 5,
          code: "GAO",
          name: "Gạo tẻ",
          measureUnit: "kg",
          groupId: 1,
          conversionRate: 1,
        },
      ],
    ]),
    groups,
    previousByCommodityId: new Map([
      [5, { unitPrice: 10000, tgsxPrice: 9000, partnerUnitPrice: 9500, effectiveDate: "2026-12-01" }],
    ]),
  });
  assert.equal(plan.problems.length, 0);
  assert.equal(plan.existingCount, 1);
  assert.equal(plan.newCount, 0);
  assert.equal(plan.items[0].action, "update-price");
  assert.equal(plan.items[0].name, "Gạo tẻ");
  assert.equal(plan.items[0].measureUnit, "kg");
  assert.equal(plan.items[0].groupId, 1);
  assert.equal(plan.items[0].conversionRate, 1);
  assert.equal(plan.items[0].unitPrice, 12000);
  assert.equal(plan.priceChanges.length, 1);
  assert.equal(plan.priceChanges[0].previousPrice, 10000);
  assert.equal(plan.priceChanges[0].newPrice, 12000);
});

test("new codes require name, unit, and valid group/conversion", () => {
  const plan = planLttpExcelImport({
    rows: [
      {
        rowNumber: 2,
        code: "MOI",
        name: "",
        measureUnit: "",
        groupName: "Lương thực",
        conversionRate: null,
        unitPrice: 1000,
        tgsxPrice: null,
        partnerUnitPrice: null,
      },
    ],
    existingByCode: new Map(),
    groups,
    previousByCommodityId: new Map(),
  });
  assert.ok(plan.problems.some((p) => /tên/i.test(p.message)));
  assert.ok(plan.problems.some((p) => /đơn vị|dvt/i.test(p.message)));
  assert.equal(plan.validCount, 0);
});

test("flags duplicate codes, negative prices, empty prices, and bad groups", () => {
  const plan = planLttpExcelImport({
    rows: [
      {
        rowNumber: 2,
        code: "A",
        name: "A",
        measureUnit: "kg",
        groupName: "Không có",
        conversionRate: 1,
        unitPrice: 1,
        tgsxPrice: null,
        partnerUnitPrice: null,
      },
      {
        rowNumber: 3,
        code: "A",
        name: "A2",
        measureUnit: "kg",
        groupName: "Khác",
        conversionRate: null,
        unitPrice: 1,
        tgsxPrice: null,
        partnerUnitPrice: null,
      },
      {
        rowNumber: 4,
        code: "B",
        name: "B",
        measureUnit: "kg",
        groupName: "Khác",
        conversionRate: null,
        unitPrice: -5,
        tgsxPrice: null,
        partnerUnitPrice: null,
      },
      {
        rowNumber: 5,
        code: "C",
        name: "C",
        measureUnit: "kg",
        groupName: "Khác",
        conversionRate: null,
        unitPrice: null,
        tgsxPrice: null,
        partnerUnitPrice: null,
      },
    ],
    existingByCode: new Map(),
    groups,
    previousByCommodityId: new Map(),
  });
  const messages = plan.problems.map((p) => p.message).join(" | ");
  assert.match(messages, /trùng/i);
  assert.match(messages, /âm/i);
  assert.match(messages, /giá/i);
  assert.match(messages, /nhóm/i);
});
