import { prisma } from "../../infra/database/prisma/prisma.client.js";
import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";
import { assertUnitIdInScope } from "../../shared/units/unit-scope.service.js";
import { assertLogicalUnitIsLevel1ForWrite } from "../../shared/units/unit-level.helpers.js";
import {
  findDateConflicts,
  historyYmd,
  lookupPricesAsOf,
  previousRange,
} from "./lttp-price-history.js";
import { assertLttpExcelImportActor } from "./lttp-excel-import-access.js";
import { assertSafeLttpExcelUpload } from "./lttp-excel-file-guard.js";
import { planLttpExcelImport } from "./lttp-excel-import-plan.js";
import { parseLttpPriceExcelBuffer } from "./lttp-excel-parse.js";
import { sanitizeExcelText } from "./lttp-excel-sanitize.js";

function parseDateOnly(value) {
  const ymd = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    throw new AppError({
      message: "Ngày không hợp lệ",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  return new Date(`${ymd}T00:00:00.000Z`);
}

function dayBefore(date) {
  const prev = new Date(date.getTime());
  prev.setUTCDate(prev.getUTCDate() - 1);
  return prev;
}

function assertImportScope(unitId, scope, effectiveUnitIds, dataScope) {
  if (!dataScope || dataScope.storageUnitId == null) {
    throw new AppError({
      message: "Thiếu phạm vi dữ liệu LTTP",
      statusCode: 500,
      code: ERROR_CODES.INTERNAL_SERVER_ERROR,
    });
  }
  if (Number(unitId) !== Number(dataScope.logicalUnitId)) {
    throw new AppError({
      message: "unitId không khớp ngữ cảnh phạm vi dữ liệu",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  assertUnitIdInScope(unitId, scope);
  if (
    Array.isArray(effectiveUnitIds) &&
    effectiveUnitIds.length &&
    !effectiveUnitIds.map(Number).includes(Number(unitId))
  ) {
    throw new AppError({
      message: "Đơn vị ngoài nhánh được phép",
      statusCode: 403,
      code: ERROR_CODES.FORBIDDEN,
    });
  }
}

async function loadImportContext({ file, unitId, effectiveDate, actor }, scope, effectiveUnitIds, dataScope, options) {
  const db = options.db || prisma;
  assertLttpExcelImportActor(actor);
  if (!options.skipScopeAssert) {
    await assertLogicalUnitIsLevel1ForWrite(dataScope.logicalUnitId);
    assertImportScope(unitId, scope, effectiveUnitIds, dataScope);
  }
  await assertSafeLttpExcelUpload(file);
  const parsed = await parseLttpPriceExcelBuffer(file.buffer);
  const storageUnitId = dataScope.storageUnitId;
  const asOf = parseDateOnly(effectiveDate);
  const groups = await db.lttpFoodGroup.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  const codes = [...new Set(parsed.items.map((row) => row.code).filter(Boolean))];
  const existing = codes.length
    ? await db.lttpCommodity.findMany({
        where: { unitId: storageUnitId, code: { in: codes } },
      })
    : [];
  const existingByCode = new Map();
  for (const row of existing) {
    existingByCode.set(row.code, row);
    existingByCode.set(String(row.code).trim().toLowerCase(), row);
  }
  const previousMap = await lookupPricesAsOf(db, {
    storageUnitId,
    asOfDate: dayBefore(asOf),
  });
  const previousByCommodityId = new Map();
  for (const commodity of existing) {
    const winner = previousMap.get(commodity.id);
    if (!winner) continue;
    const history = await db.lttpCommodityPriceHistory.findMany({
      where: { commodityId: commodity.id },
      orderBy: [{ effectiveDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    });
    const range = previousRange(history, winner);
    previousByCommodityId.set(commodity.id, {
      unitPrice: winner.unitPrice != null ? Number(winner.unitPrice) : null,
      tgsxPrice: winner.tgsxPrice != null ? Number(winner.tgsxPrice) : null,
      partnerUnitPrice: winner.partnerUnitPrice != null ? Number(winner.partnerUnitPrice) : null,
      effectiveDate: historyYmd(winner.effectiveDate),
      previousTo: range.to,
    });
  }
  const plan = planLttpExcelImport({
    rows: parsed.items,
    existingByCode,
    groups,
    previousByCommodityId,
  });
  const existingIds = plan.items.filter((item) => item.commodityId).map((item) => item.commodityId);
  const conflicts = await findDateConflicts(db, {
    commodityIds: existingIds,
    effectiveDate: asOf,
  });
  return { db, parsed, plan, asOf, storageUnitId, conflicts };
}

function previewPayload(ctx, effectiveDate) {
  return {
    readCount: ctx.plan.readCount,
    existingCount: ctx.plan.existingCount,
    newCount: ctx.plan.newCount,
    validCount: ctx.plan.validCount,
    problemCount: ctx.plan.problems.length,
    problems: ctx.plan.problems,
    items: ctx.plan.items.map((item) => ({
      rowNumber: item.rowNumber,
      action: item.action,
      code: item.code,
      name: item.name,
      measureUnit: item.measureUnit,
      unitPrice: item.unitPrice,
      tgsxPrice: item.tgsxPrice,
      partnerUnitPrice: item.partnerUnitPrice,
    })),
    priceChanges: ctx.plan.priceChanges.map((change) => ({
      ...change,
      effectiveDate: String(effectiveDate).slice(0, 10),
    })),
    needsConfirmOverwrite: ctx.conflicts.length > 0,
    conflicts: ctx.conflicts,
  };
}

async function previewLttpPriceExcelImport(input, scope, effectiveUnitIds, dataScope, options = {}) {
  const ctx = await loadImportContext(input, scope, effectiveUnitIds, dataScope, options);
  return previewPayload(ctx, input.effectiveDate);
}

async function confirmLttpPriceExcelImport(input, scope, effectiveUnitIds, dataScope, options = {}) {
  const ctx = await loadImportContext(input, scope, effectiveUnitIds, dataScope, options);
  if (ctx.plan.problems.length) {
    throw new AppError({
      message: "File còn dòng lỗi — sửa rồi đọc lại trước khi lưu.",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      details: { problems: ctx.plan.problems },
    });
  }
  if (!ctx.plan.items.length) {
    throw new AppError({
      message: "Không có dòng hợp lệ để lưu.",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  if (ctx.conflicts.length && !input.confirmOverwrite) {
    throw new AppError({
      message: "Một số mặt hàng đã có giá đúng ngày áp dụng này.",
      statusCode: 409,
      code: ERROR_CODES.CONFLICT,
      details: { conflicts: ctx.conflicts, needsConfirm: true },
    });
  }
  const note = sanitizeExcelText(input.note || "", { maxLength: 500 }) || null;
  const actorUserId = input.actor?.id ?? input.actorUserId ?? null;
  const { db, asOf, storageUnitId } = ctx;
  const savedItems = [];
  await db.$transaction(async (tx) => {
    for (const item of ctx.plan.items) {
      if (item.action !== "create") {
        savedItems.push(item);
        continue;
      }
      const created = await tx.lttpCommodity.create({
        data: {
          unitId: storageUnitId,
          groupId: item.groupId,
          code: item.code,
          name: item.name,
          measureUnit: item.measureUnit,
          conversionRate: item.conversionRate != null ? String(item.conversionRate) : null,
          isActive: true,
        },
      });
      savedItems.push({ ...item, commodityId: created.id });
    }
    const table = await tx.lttpPriceTable.upsert({
      where: { unitId_effectiveDate: { unitId: storageUnitId, effectiveDate: asOf } },
      create: { unitId: storageUnitId, effectiveDate: asOf, note },
      update: { note },
    });
    const commodityIds = savedItems.map((item) => item.commodityId);
    await tx.lttpPriceRow.deleteMany({
      where: { priceTableId: table.id, commodityId: { in: commodityIds } },
    });
    await tx.lttpPriceRow.createMany({
      data: savedItems.map((item) => ({
        priceTableId: table.id,
        commodityId: item.commodityId,
        unitPrice: String(item.unitPrice),
        tgsxPrice: item.tgsxPrice != null ? String(item.tgsxPrice) : null,
        partnerUnitPrice: item.partnerUnitPrice != null ? String(item.partnerUnitPrice) : null,
      })),
    });
    await tx.lttpCommodityPriceHistory.createMany({
      data: savedItems.map((item) => ({
        commodityId: item.commodityId,
        unitPrice: String(item.unitPrice),
        tgsxPrice: item.tgsxPrice != null ? String(item.tgsxPrice) : null,
        partnerUnitPrice: item.partnerUnitPrice != null ? String(item.partnerUnitPrice) : null,
        effectiveDate: asOf,
        changedByUserId: actorUserId,
        source: input.confirmOverwrite ? "overwrite" : "excel-import",
      })),
    });
    const partnerTable = await tx.lttpPartnerPriceTable.upsert({
      where: { unitId_effectiveDate: { unitId: storageUnitId, effectiveDate: asOf } },
      create: { unitId: storageUnitId, effectiveDate: asOf, note: null },
      update: {},
    });
    await tx.lttpPartnerPriceRow.deleteMany({
      where: { priceTableId: partnerTable.id, commodityId: { in: commodityIds } },
    });
    await tx.lttpPartnerPriceRow.createMany({
      data: savedItems.map((item) => ({
        priceTableId: partnerTable.id,
        commodityId: item.commodityId,
        partnerUnitPrice: item.partnerUnitPrice != null ? String(item.partnerUnitPrice) : null,
      })),
    });
  });
  const changes = ctx.plan.priceChanges.map((change) => ({
    ...change,
    commodityId:
      change.commodityId ??
      savedItems.find((item) => item.code === change.code)?.commodityId ??
      null,
    effectiveDate: historyYmd(asOf),
  }));
  if (!options.skipScopeAssert && changes.length) {
    const { queuePriceChangeNotify } = await import("../notifications/notifications.events.js");
    queuePriceChangeNotify({
      storageUnitId,
      actorUserId,
      changes,
    });
  }
  return {
    ...previewPayload(ctx, input.effectiveDate),
    changedCount: changes.length,
    changes,
  };
}

export { confirmLttpPriceExcelImport, previewLttpPriceExcelImport };
