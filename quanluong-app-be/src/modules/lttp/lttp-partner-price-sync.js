function moneyOrNull(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function historyRowsForPartnerTableWrite({
  partnerRows,
  currentByCommodityId,
  effectiveDate,
  changedByUserId,
  source,
}) {
  const rows = [];
  for (const row of partnerRows || []) {
    const current = currentByCommodityId.get(row.commodityId);
    if (current?.unitPrice == null || !Number.isFinite(Number(current.unitPrice))) continue;
    const partner = moneyOrNull(row.partnerUnitPrice);
    const tgsx = moneyOrNull(current.tgsxPrice);
    rows.push({
      commodityId: row.commodityId,
      unitPrice: String(current.unitPrice),
      tgsxPrice: tgsx != null ? String(tgsx) : null,
      partnerUnitPrice: partner != null ? String(partner) : null,
      effectiveDate,
      changedByUserId: changedByUserId ?? null,
      source,
    });
  }
  return rows;
}

function partnerTableRowsFromPriceWrite(rows) {
  return (rows || []).map((row) => {
    const partner = moneyOrNull(row.partnerUnitPrice);
    return {
      commodityId: row.commodityId,
      partnerUnitPrice: partner != null ? String(partner) : null,
    };
  });
}

async function upsertPartnerPriceRows(tx, { unitId, effectiveDate, rows, replaceCommodityIds }) {
  if (!rows?.length) return;
  const table = await tx.lttpPartnerPriceTable.upsert({
    where: { unitId_effectiveDate: { unitId, effectiveDate } },
    create: { unitId, effectiveDate, note: null },
    update: {},
  });
  const commodityIds = replaceCommodityIds ?? rows.map((row) => row.commodityId);
  await tx.lttpPartnerPriceRow.deleteMany({
    where: { priceTableId: table.id, commodityId: { in: commodityIds } },
  });
  await tx.lttpPartnerPriceRow.createMany({
    data: partnerTableRowsFromPriceWrite(rows).map((row) => ({
      priceTableId: table.id,
      commodityId: row.commodityId,
      partnerUnitPrice: row.partnerUnitPrice,
    })),
  });
}

export {
  historyRowsForPartnerTableWrite,
  partnerTableRowsFromPriceWrite,
  upsertPartnerPriceRows,
};
