import { matchNewtableRow } from "./lttpNewtableFilters.js";

/** Local calendar day (YYYY-MM-DD). Uses the Date's local fields, not UTC. */
export function defaultNewtableViewDate(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function newtableViewPriceColumns(canPartner) {
  const columns = [
    { key: "unitPrice", label: "Giá thị trường" },
    { key: "tgsxPrice", label: "Giá TGSX" },
  ];
  if (!canPartner) {
    return columns;
  }
  return [...columns, { key: "partnerUnitPrice", label: "Giá đối tác" }];
}

function priceOrNull(value) {
  if (value == null || value === "") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Read-only newtable rows: active commodities joined to effective prices.
 * Empty filters keep the full active list.
 */
export function buildNewtableViewRows({
  commodities = [],
  items = [],
  filters,
  canPartner = false,
} = {}) {
  const priceById = new Map();
  for (const item of items) {
    const id = item?.commodity?.id;
    if (id == null) continue;
    priceById.set(id, item);
  }

  const source =
    commodities.length > 0
      ? commodities.filter((c) => c.isActive !== false)
      : items.map((item) => item.commodity).filter(Boolean);

  const rows = [];
  for (const commodity of source) {
    const hit = priceById.get(commodity.id);
    const row = {
      commodityId: commodity.id,
      code: commodity.code ?? hit?.commodity?.code ?? "",
      name: commodity.name ?? hit?.commodity?.name ?? "",
      measureUnit: commodity.measureUnit ?? hit?.commodity?.measureUnit ?? "",
      unitPrice: priceOrNull(hit?.unitPrice),
      tgsxPrice: priceOrNull(hit?.tgsxPrice),
      ...(canPartner ? { partnerUnitPrice: priceOrNull(hit?.partnerUnitPrice) } : {}),
    };
    if (!matchNewtableRow(row, commodity, filters || {})) {
      continue;
    }
    rows.push(row);
  }
  return rows;
}
