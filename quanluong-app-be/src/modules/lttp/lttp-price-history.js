/**
 * Tra giá theo mặt hàng: bản ghi mới nhất có effectiveDate <= ngày cần.
 * Cùng ngày: createdAt mới hơn, rồi id lớn hơn.
 */

function ymd(value) {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 10);
  const date = new Date(value);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

function compareHistoryWinner(a, b) {
  const dateCmp = ymd(a.effectiveDate).localeCompare(ymd(b.effectiveDate));
  if (dateCmp !== 0) return dateCmp;
  const createdCmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  if (createdCmp !== 0) return createdCmp;
  return Number(a.id) - Number(b.id);
}

function pickPriceAsOf(rows, asOfYmd) {
  let winner = null;
  for (const row of rows || []) {
    if (ymd(row.effectiveDate) > asOfYmd) continue;
    if (!winner || compareHistoryWinner(row, winner) > 0) winner = row;
  }
  return winner;
}

function winnersByCommodity(rows, asOfYmd) {
  const grouped = new Map();
  for (const row of rows || []) {
    const list = grouped.get(row.commodityId) || [];
    list.push(row);
    grouped.set(row.commodityId, list);
  }
  const out = new Map();
  for (const [commodityId, list] of grouped) {
    const winner = pickPriceAsOf(list, asOfYmd);
    if (winner) out.set(commodityId, winner);
  }
  return out;
}

async function loadHistoryRows(db, commodityIds, asOfDate) {
  if (!commodityIds.length) return [];
  if (typeof db.lttpCommodityPriceHistory?.findMany !== "function") return [];
  return db.lttpCommodityPriceHistory.findMany({
    where: {
      commodityId: { in: commodityIds },
      effectiveDate: { lte: asOfDate },
    },
    orderBy: [{ effectiveDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
}

async function lookupPartnerPricesAsOf(db, { storageUnitId, asOfDate }) {
  if (typeof db.lttpPartnerPriceTable?.findFirst !== "function") return new Map();
  const table = await db.lttpPartnerPriceTable.findFirst({
    where: {
      unitId: storageUnitId,
      effectiveDate: { lte: asOfDate },
    },
    orderBy: { effectiveDate: "desc" },
    include: { rows: true },
  });
  return new Map(
    (table?.rows || []).map((row) => [
      row.commodityId,
      row.partnerUnitPrice != null ? row.partnerUnitPrice : null,
    ]),
  );
}

function withPartnerFallback(winner, partnerPrice) {
  if (!winner) return winner;
  if (winner.partnerUnitPrice != null) return winner;
  if (partnerPrice == null) return winner;
  return { ...winner, partnerUnitPrice: partnerPrice };
}

async function lookupPricesAsOf(db, { storageUnitId, asOfDate }) {
  const commodities = await db.lttpCommodity.findMany({
    where: { unitId: storageUnitId },
    select: { id: true },
  });
  const ids = commodities.map((row) => row.id);
  const rows = await loadHistoryRows(db, ids, asOfDate);
  const winners = winnersByCommodity(rows, ymd(asOfDate));
  const partnerByCid = await lookupPartnerPricesAsOf(db, { storageUnitId, asOfDate });
  const merged = new Map();
  for (const [commodityId, winner] of winners) {
    merged.set(commodityId, withPartnerFallback(winner, partnerByCid.get(commodityId) ?? null));
  }
  return merged;
}

async function findDateConflicts(db, { commodityIds, effectiveDate }) {
  if (!commodityIds.length) return [];
  if (typeof db.lttpCommodityPriceHistory?.findMany !== "function") return [];
  const rows = await db.lttpCommodityPriceHistory.findMany({
    where: {
      commodityId: { in: commodityIds },
      effectiveDate,
    },
    include: { commodity: { select: { id: true, code: true, name: true } } },
    orderBy: [{ commodityId: "asc" }, { createdAt: "desc" }, { id: "desc" }],
  });
  const seen = new Set();
  const conflicts = [];
  for (const row of rows) {
    if (seen.has(row.commodityId)) continue;
    seen.add(row.commodityId);
    conflicts.push({
      commodityId: row.commodityId,
      code: row.commodity?.code ?? "",
      name: row.commodity?.name ?? "",
      effectiveDate: ymd(row.effectiveDate),
      unitPrice: Number(row.unitPrice),
    });
  }
  return conflicts;
}

function previousRange(historyRows, winner) {
  if (!winner) return { from: null, to: null, price: null };
  const sorted = [...historyRows].sort(compareHistoryWinner);
  const idx = sorted.findIndex((row) => row.id === winner.id);
  const next = idx >= 0 ? sorted[idx + 1] : null;
  let to = null;
  if (next) {
    const nextDate = new Date(`${ymd(next.effectiveDate)}T00:00:00.000Z`);
    nextDate.setUTCDate(nextDate.getUTCDate() - 1);
    to = ymd(nextDate);
  }
  return {
    from: ymd(winner.effectiveDate),
    to,
    price: Number(winner.unitPrice),
  };
}

export {
  compareHistoryWinner,
  findDateConflicts,
  loadHistoryRows,
  lookupPartnerPricesAsOf,
  lookupPricesAsOf,
  pickPriceAsOf,
  previousRange,
  winnersByCommodity,
  ymd as historyYmd,
};
