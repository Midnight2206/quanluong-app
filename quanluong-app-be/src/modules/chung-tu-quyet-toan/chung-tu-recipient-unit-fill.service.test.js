import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";
process.env.JWT_ACCESS_SECRET ||= "test-jwt-secret";
process.env.SESSION_SECRET ||= "test-session-secret";

const prismaRecipientDefaultFindMany = mock.fn(async () => []);
const prismaUnitFindMany = mock.fn(async () => []);
const prismaUserFindMany = mock.fn(async () => []);

const prismaMock = {
  lttpRecipientUnitDefaultUser: {
    findMany: prismaRecipientDefaultFindMany,
  },
  unit: {
    findMany: prismaUnitFindMany,
  },
  user: {
    findMany: prismaUserFindMany,
  },
};

mock.module("../../infra/database/prisma/prisma.client.js", {
  namedExports: {
    prisma: prismaMock,
  },
});

const {
  mergeRecipientUnitFillFields,
  loadRecipientUnitFillMap,
  attachRecipientUnitFillToMonthlyContexts,
  resolveRecipientUnitFillForSlip,
} = await import("./chung-tu-recipient-unit-fill.service.js");
import { resolveLegacyNamedRangeFieldKey } from "./chung-tu-named-range-display.js";
import {
  getDerivedNamedRangeSetForCategory,
  CHUNG_TU_CATEGORY_KEYS,
} from "./chung-tu-category.constants.js";

function nvqlUser({ id, unitId, fullName, rankAbbr = "", department = "", terms }) {
  return {
    id,
    username: `nvql${id}`,
    unitId,
    profile: { fullName, rankAbbr, department },
    userUnitTerms: terms ?? [{ unitId, effectiveDate: "2026-01-01" }],
  };
}

test.beforeEach(() => {
  prismaRecipientDefaultFindMany.mock.resetCalls();
  prismaUnitFindMany.mock.resetCalls();
  prismaUserFindMany.mock.resetCalls();
  prismaRecipientDefaultFindMany.mock.mockImplementation(async () => []);
  prismaUnitFindMany.mock.mockImplementation(async () => []);
  prismaUserFindMany.mock.mockImplementation(async () => []);
});

test("mergeRecipientUnitFillFields writes recipient fill fields", () => {
  const ctx = { sheetName: "DV A", donVi: "Don vi cap minh", recipientUnitName: "" };
  mergeRecipientUnitFillFields(ctx, {
    nguoiNhanHang: "Nguyễn Văn A",
    nguoiNhan: "Nguyễn Văn A",
    donVi: "Tiểu đoàn 1",
    diaChi: "Phòng hậu cần",
    signatureName: "Th/tá Nguyễn Văn A",
  });
  assert.equal(ctx.nguoiNhanHang, "Nguyễn Văn A");
  assert.equal(ctx.nguoiNhan, "Nguyễn Văn A");
  assert.equal(ctx.donVi, "Don vi cap minh");
  assert.equal(ctx.recipientUnitName, "Tiểu đoàn 1");
  assert.equal(ctx.diaChi, "Phòng hậu cần");
  assert.equal(ctx.signatureName, "Th/tá Nguyễn Văn A");
});

test("loadRecipientUnitFillMap uses NVQL at month and unit address", async () => {
  prismaUserFindMany.mock.mockImplementation(async () => [
    nvqlUser({
      id: 1,
      unitId: 10,
      fullName: "Nguyễn Văn A",
      rankAbbr: "Th/tá",
      department: "Phòng hậu cần",
    }),
  ]);
  prismaRecipientDefaultFindMany.mock.mockImplementation(async () => [
    { recipientUnitId: 10, address: "Kho A" },
  ]);
  prismaUnitFindMany.mock.mockImplementation(async () => [{ id: 10, name: "Tiểu đoàn 1" }]);

  const fillMap = await loadRecipientUnitFillMap([10], { asOfDate: "2026-06-05" });
  const fill = fillMap.get(10);
  assert.equal(fill.nguoiNhan, fill.nguoiNhanHang);
  assert.equal(fill.nguoiNhan, "Nguyễn Văn A");
  assert.equal(fill.diaChi, "Kho A");
  assert.equal(fill.signatureName, "Th/tá Nguyễn Văn A");
  assert.equal(fill.donVi, "Tiểu đoàn 1");
});

test("loadRecipientUnitFillMap signatureName falls back to name without rank", async () => {
  prismaUserFindMany.mock.mockImplementation(async () => [
    nvqlUser({ id: 2, unitId: 11, fullName: "Trần Thị B", department: "Kho A" }),
  ]);
  prismaUnitFindMany.mock.mockImplementation(async () => [{ id: 11, name: "Kho A" }]);

  const fill = (await loadRecipientUnitFillMap([11])).get(11);
  assert.equal(fill.signatureName, "Trần Thị B");
});

test("old slip prefers NVQL of that month over snapshot", async () => {
  prismaUserFindMany.mock.mockImplementation(async () => [
    nvqlUser({
      id: 1,
      unitId: 10,
      fullName: "NVQL tháng 1",
      terms: [{ unitId: 10, effectiveDate: "2026-01-01" }],
    }),
  ]);
  prismaUnitFindMany.mock.mockImplementation(async () => [{ id: 10, name: "Tiểu đoàn 1" }]);
  const fill = await resolveRecipientUnitFillForSlip({
    recipientUnitId: 10,
    issueDate: "2026-01-20",
    recipientDisplayName: "Tên snapshot cũ",
    recipientUnit: { name: "Tiểu đoàn 1" },
  });
  assert.equal(fill.nguoiNhanHang, "NVQL tháng 1");
});

test("slip falls back to snapshot when unit has no NVQL at that month", async () => {
  prismaUserFindMany.mock.mockImplementation(async () => []);
  prismaUnitFindMany.mock.mockImplementation(async () => [{ id: 10, name: "Tiểu đoàn 1" }]);
  const fill = await resolveRecipientUnitFillForSlip({
    recipientUnitId: 10,
    issueDate: "2026-01-20",
    recipientDisplayName: "Tên snapshot cũ",
    recipientUnit: { name: "Tiểu đoàn 1" },
  });
  assert.equal(fill.nguoiNhanHang, "Tên snapshot cũ");
});

test("attachRecipientUnitFillToMonthlyContexts fills by-day contexts", async () => {
  prismaUserFindMany.mock.mockImplementation(async () => [
    nvqlUser({
      id: 1,
      unitId: 10,
      fullName: "Nguyễn Văn A",
      rankAbbr: "Th/tá",
      department: "Phòng hậu cần",
    }),
  ]);
  prismaUnitFindMany.mock.mockImplementation(async () => [{ id: 10, name: "Tiểu đoàn 1" }]);

  const monthly = {
    sheetContexts: [{ recipientUnitId: 10, periodDate: "2026-06-05", donVi: "Cap minh" }],
  };
  await attachRecipientUnitFillToMonthlyContexts(monthly, { aggregationMode: "by-day" });
  const ctx = monthly.sheetContexts[0];
  assert.equal(ctx.nguoiNhan, "Nguyễn Văn A");
  assert.equal(ctx.diaChi, "Phòng hậu cần");
  assert.equal(ctx.signatureName, "Th/tá Nguyễn Văn A");
  assert.equal(ctx.donVi, "Cap minh");
  assert.equal(ctx.recipientUnitName, "Tiểu đoàn 1");
});

test("legacy named range keys map nguoiNhanHang and donVi", () => {
  assert.equal(resolveLegacyNamedRangeFieldKey("nguoinhanhang"), "nguoiNhanHang");
  assert.equal(resolveLegacyNamedRangeFieldKey("donvi"), "donVi");
  assert.equal(resolveLegacyNamedRangeFieldKey("diachi"), "donVi");
});

test("PXK and PNK include recipient named ranges", () => {
  const pxk = getDerivedNamedRangeSetForCategory(CHUNG_TU_CATEGORY_KEYS.PHIEU_XUAT_KHO);
  const pnk = getDerivedNamedRangeSetForCategory(CHUNG_TU_CATEGORY_KEYS.PHIEU_NHAP_KHO);
  assert.ok(pxk.has("nguoiNhanHang"));
  assert.ok(pxk.has("donVi"));
  assert.ok(pxk.has("nguoiNhan"));
  assert.ok(pxk.has("diaChi"));
  assert.ok(pxk.has("lyDoXuatKho"));
  assert.ok(pxk.has("xuatTaiKho"));
  assert.ok(pxk.has("diaDiem"));
  assert.ok(pnk.has("nguoiNhanHang"));
  assert.ok(pnk.has("donVi"));
  assert.ok(pnk.has("canCuPnk"));
});
