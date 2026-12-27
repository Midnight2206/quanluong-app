import { prisma } from "../../infra/database/prisma/prisma.client.js";
import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";
import {
  assertUnitIdInScope,
} from "../../shared/units/unit-scope.service.js";
import { compareHistoryWinner, findDateConflicts, lookupPricesAsOf, historyYmd, previousRange } from "./lttp-price-history.js";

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

function assertScope(unitId, scope, effectiveUnitIds, dataScope) {
  if (Number(unitId) !== Number(dataScope.logicalUnitId)) {
    throw new AppError({
      message: "Đơn vị không khớp phạm vi dữ liệu",
      statusCode: 403,
      code: ERROR_CODES.FORBIDDEN,
    });
  }
  assertUnitIdInScope(unitId, scope);
  if (Array.isArray(effectiveUnitIds) && effectiveUnitIds.length && !effectiveUnitIds.map(Number).includes(Number(unitId))) {
    throw new AppError({
      message: "Đơn vị ngoài nhánh được phép",
      statusCode: 403,
      code: ERROR_CODES.FORBIDDEN,
    });
  }
}

function hasFilter(query) {
  return Boolean(
    query.groupId ||
      query.supplierId ||
      String(query.name || "").trim() ||
      String(query.code || "").trim(),
  );
}

async function listPriceBoard(query, scope, effectiveUnitIds, dataScope) {
  assertScope(query.unitId, scope, effectiveUnitIds, dataScope);
  if (!hasFilter(query)) {
    return { items: [], filtered: false };
  }
  const storageUnitId = dataScope.storageUnitId;
  const asOf = parseDateOnly(query.date || new Date().toISOString().slice(0, 10));
  const where = { unitId: storageUnitId };
  if (query.groupId) where.groupId = Number(query.groupId);
  if (String(query.name || "").trim()) {
    where.name = { contains: String(query.name).trim() };
  }
  if (String(query.code || "").trim()) {
    where.code = { contains: String(query.code).trim() };
  }
  if (query.supplierId) {
    where.lttpCommodityDefaultSupplier = { lttpSupplierId: Number(query.supplierId) };
  }
  const commodities = await prisma.lttpCommodity.findMany({
    where,
    orderBy: { code: "asc" },
    include: {
      group: true,
      lttpCommodityDefaultSupplier: { include: { lttpSupplier: true } },
    },
    take: 200,
  });
  const prices = await lookupPricesAsOf(prisma, { storageUnitId, asOfDate: asOf });
  return {
    filtered: true,
    asOfDate: historyYmd(asOf),
    items: commodities.map((row) => {
      const price = prices.get(row.id);
      return {
        id: row.id,
        code: row.code,
        name: row.name,
        measureUnit: row.measureUnit,
        groupName: row.group?.name ?? "",
        defaultSupplierName: row.lttpCommodityDefaultSupplier?.lttpSupplier?.name ?? "",
        unitPrice: price?.unitPrice != null ? Number(price.unitPrice) : null,
        partnerUnitPrice: price?.partnerUnitPrice != null ? Number(price.partnerUnitPrice) : null,
        priceEffectiveDate: price ? historyYmd(price.effectiveDate) : null,
      };
    }),
  };
}

async function getItemManageDetail(id, query, scope, effectiveUnitIds, dataScope) {
  const commodity = await prisma.lttpCommodity.findFirst({
    where: { id: Number(id) },
    include: {
      group: true,
      lttpCommodityDefaultSupplier: { include: { lttpSupplier: true } },
    },
  });
  if (!commodity) {
    throw new AppError({
      message: "Không tìm thấy mặt hàng",
      statusCode: 404,
      code: ERROR_CODES.NOT_FOUND,
    });
  }
  if (Number(commodity.unitId) !== Number(dataScope.storageUnitId)) {
    throw new AppError({
      message: "Mặt hàng ngoài kho đơn vị",
      statusCode: 403,
      code: ERROR_CODES.FORBIDDEN,
    });
  }
  assertUnitIdInScope(dataScope.logicalUnitId, scope);
  const asOf = parseDateOnly(query.date || new Date().toISOString().slice(0, 10));
  const prices = await lookupPricesAsOf(prisma, {
    storageUnitId: dataScope.storageUnitId,
    asOfDate: asOf,
  });
  const current = prices.get(commodity.id);
  const history = await prisma.lttpCommodityPriceHistory.findMany({
    where: { commodityId: commodity.id },
    orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    include: { changedBy: { select: { id: true, username: true } } },
  });
  return {
    commodity: {
      id: commodity.id,
      code: commodity.code,
      name: commodity.name,
      measureUnit: commodity.measureUnit,
      conversionRate: commodity.conversionRate != null ? Number(commodity.conversionRate) : null,
      isActive: commodity.isActive,
      groupName: commodity.group?.name ?? "",
      defaultSupplierId: commodity.lttpCommodityDefaultSupplier?.lttpSupplierId ?? null,
      defaultSupplierName: commodity.lttpCommodityDefaultSupplier?.lttpSupplier?.name ?? "",
    },
    current: current
      ? {
          unitPrice: Number(current.unitPrice),
          partnerUnitPrice: current.partnerUnitPrice != null ? Number(current.partnerUnitPrice) : null,
          tgsxPrice: current.tgsxPrice != null ? Number(current.tgsxPrice) : null,
          effectiveDate: historyYmd(current.effectiveDate),
        }
      : null,
    history: history.map((row) => {
      const older = [...history]
        .filter((candidate) => compareHistoryWinner(candidate, row) < 0)
        .sort(compareHistoryWinner)
        .at(-1);
      return {
        id: row.id,
        unitPrice: Number(row.unitPrice),
        previousPrice: older ? Number(older.unitPrice) : null,
        partnerUnitPrice: row.partnerUnitPrice != null ? Number(row.partnerUnitPrice) : null,
        effectiveDate: historyYmd(row.effectiveDate),
        createdAt: row.createdAt,
        source: row.source,
        changedBy: row.changedBy?.username ?? null,
      };
    }),
  };
}

async function patchItemPrice(id, body, actorUserId, scope, effectiveUnitIds, dataScope) {
  const detail = await getItemManageDetail(id, { date: body.effectiveDate }, scope, effectiveUnitIds, dataScope);
  const ed = parseDateOnly(body.effectiveDate);
  const conflicts = await findDateConflicts(prisma, {
    commodityIds: [detail.commodity.id],
    effectiveDate: ed,
  });
  if (conflicts.length && !body.confirmOverwrite) {
    throw new AppError({
      message: "Mặt hàng đã có giá đúng ngày áp dụng này.",
      statusCode: 409,
      code: ERROR_CODES.CONFLICT,
      details: { conflicts, needsConfirm: true },
    });
  }
  const previous = detail.current;
  await prisma.lttpCommodityPriceHistory.create({
    data: {
      commodityId: detail.commodity.id,
      unitPrice: String(body.unitPrice),
      tgsxPrice: previous?.tgsxPrice != null ? String(previous.tgsxPrice) : null,
      partnerUnitPrice:
        body.partnerUnitPrice != null && body.partnerUnitPrice !== ""
          ? String(body.partnerUnitPrice)
          : null,
      effectiveDate: ed,
      changedByUserId: actorUserId ?? null,
      source: body.confirmOverwrite ? "overwrite" : "item-manage",
    },
  });
  if (body.defaultSupplierId !== undefined) {
    const { putLttpCommodityDefaultSupplier } = await import("./lttp.service.js");
    await putLttpCommodityDefaultSupplier(
      { commodityId: detail.commodity.id, lttpSupplierId: body.defaultSupplierId },
      scope,
      effectiveUnitIds,
      dataScope,
    );
  }
  const { queuePriceChangeNotify } = await import("../notifications/notifications.events.js");
  queuePriceChangeNotify({
    storageUnitId: dataScope.storageUnitId,
    actorUserId,
    changes: [
      {
        commodityId: detail.commodity.id,
        previousPrice: previous?.unitPrice ?? null,
        newPrice: Number(body.unitPrice),
        effectiveDate: historyYmd(ed),
      },
    ],
  });
  return getItemManageDetail(id, { date: body.effectiveDate }, scope, effectiveUnitIds, dataScope);
}

async function describePriceChanges(changes) {
  const out = [];
  for (const change of changes || []) {
    const history = await prisma.lttpCommodityPriceHistory.findMany({
      where: { commodityId: change.commodityId },
      orderBy: [{ effectiveDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    });
    const before = history.filter((row) => historyYmd(row.effectiveDate) < change.effectiveDate);
    const winner = before.length ? before[before.length - 1] : null;
    const range = previousRange(history, winner);
    out.push({
      ...change,
      previousPrice: change.previousPrice,
      previousFrom: range.from,
      previousTo: range.to,
    });
  }
  return out;
}

export {
  describePriceChanges,
  getItemManageDetail,
  listPriceBoard,
  patchItemPrice,
};
