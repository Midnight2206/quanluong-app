import { LTTP_OTHER_GROUP_CODE } from "./lttp.constants.js";

function normalizeGroupMatchKey(v) {
  return String(v ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0111/g, "d")
    .replace(/\u0110/g, "d")
    .replace(/\s+/g, " ");
}

function problem(rowNumber, code, message) {
  return { rowNumber, code: code || "", message };
}

function isNegativeToken(value) {
  return value === "negative";
}

function numericOrNull(value) {
  if (value == null || value === "" || value === "negative") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function resolveGroup(row, groups) {
  const other = groups.find((g) => g.code === LTTP_OTHER_GROUP_CODE);
  const name = String(row.groupName || "").trim();
  const code = String(row.groupCode || "").trim();
  if (name) {
    const key = normalizeGroupMatchKey(name);
    const found = groups.find((g) => normalizeGroupMatchKey(g.name) === key);
    return found || null;
  }
  if (code) {
    return groups.find((g) => String(g.code).trim().toLowerCase() === code.toLowerCase()) || null;
  }
  return other || null;
}

function planLttpExcelImport({ rows, existingByCode, groups, previousByCommodityId }) {
  const problems = [];
  const items = [];
  const seen = new Map();
  for (const row of rows || []) {
    const code = String(row.code || "").trim();
    if (!code) {
      problems.push(problem(row.rowNumber, "", "Thiếu mã hàng."));
      continue;
    }
    if (seen.has(code)) {
      problems.push(problem(row.rowNumber, code, `Mã «${code}» bị trùng trong file.`));
      continue;
    }
    seen.set(code, row.rowNumber);
    if (
      isNegativeToken(row.unitPrice) ||
      isNegativeToken(row.tgsxPrice) ||
      isNegativeToken(row.partnerUnitPrice) ||
      isNegativeToken(row.conversionRate) ||
      Number(row.unitPrice) < 0 ||
      Number(row.tgsxPrice) < 0 ||
      Number(row.partnerUnitPrice) < 0 ||
      Number(row.conversionRate) < 0
    ) {
      problems.push(problem(row.rowNumber, code, "Giá hoặc tỷ lệ quy đổi không được âm."));
      continue;
    }
    const unitPrice = numericOrNull(row.unitPrice);
    const tgsxPrice = numericOrNull(row.tgsxPrice);
    const partnerUnitPrice = numericOrNull(row.partnerUnitPrice);
    if (unitPrice == null && tgsxPrice == null && partnerUnitPrice == null) {
      problems.push(problem(row.rowNumber, code, "Cả ba cột giá đều trống."));
      continue;
    }
    const existing = existingByCode.get(code) || existingByCode.get(code.toLowerCase());
    if (existing) {
      const previous = previousByCommodityId.get(existing.id) || null;
      const nextUnit = unitPrice ?? (previous?.unitPrice != null ? Number(previous.unitPrice) : null);
      if (nextUnit == null) {
        problems.push(problem(row.rowNumber, code, "Thiếu đơn giá thị trường."));
        continue;
      }
      const nextTgsx = tgsxPrice ?? (previous?.tgsxPrice != null ? Number(previous.tgsxPrice) : null);
      const nextPartner =
        partnerUnitPrice ?? (previous?.partnerUnitPrice != null ? Number(previous.partnerUnitPrice) : null);
      items.push({
        action: "update-price",
        rowNumber: row.rowNumber,
        commodityId: existing.id,
        code,
        name: existing.name,
        measureUnit: existing.measureUnit,
        groupId: existing.groupId,
        conversionRate: existing.conversionRate != null ? Number(existing.conversionRate) : null,
        unitPrice: nextUnit,
        tgsxPrice: nextTgsx,
        partnerUnitPrice: nextPartner,
        previous,
      });
      continue;
    }
    if (!String(row.name || "").trim()) {
      problems.push(problem(row.rowNumber, code, "Mặt hàng mới thiếu tên."));
    }
    if (!String(row.measureUnit || "").trim()) {
      problems.push(problem(row.rowNumber, code, "Mặt hàng mới thiếu đơn vị tính."));
    }
    const group = resolveGroup(row, groups);
    if (!group) {
      problems.push(problem(row.rowNumber, code, "Nhóm không hợp lệ."));
      continue;
    }
    const isOther = group.code === LTTP_OTHER_GROUP_CODE;
    const conv = numericOrNull(row.conversionRate);
    if (isOther && conv != null) {
      problems.push(problem(row.rowNumber, code, "Nhóm «Khác» không dùng tỷ lệ quy đổi."));
      continue;
    }
    if (!isOther && (conv == null || conv <= 0)) {
      problems.push(problem(row.rowNumber, code, "Tỷ lệ quy đổi không hợp lệ."));
      continue;
    }
    if (!String(row.name || "").trim() || !String(row.measureUnit || "").trim()) {
      continue;
    }
    if (unitPrice == null) {
      problems.push(problem(row.rowNumber, code, "Mặt hàng mới cần đơn giá thị trường."));
      continue;
    }
    items.push({
      action: "create",
      rowNumber: row.rowNumber,
      commodityId: null,
      code,
      name: String(row.name).trim(),
      measureUnit: String(row.measureUnit).trim(),
      groupId: group.id,
      conversionRate: isOther ? null : conv,
      unitPrice,
      tgsxPrice,
      partnerUnitPrice,
      previous: null,
    });
  }
  const priceChanges = items
    .filter((item) => {
      const prev = item.previous?.unitPrice != null ? Number(item.previous.unitPrice) : null;
      return prev == null || prev !== Number(item.unitPrice);
    })
    .map((item) => ({
      commodityId: item.commodityId,
      code: item.code,
      name: item.name,
      previousPrice: item.previous?.unitPrice != null ? Number(item.previous.unitPrice) : null,
      previousFrom: item.previous?.effectiveDate ?? null,
      previousTo: item.previous?.previousTo ?? null,
      newPrice: Number(item.unitPrice),
    }));
  return {
    items,
    problems,
    existingCount: items.filter((item) => item.action === "update-price").length,
    newCount: items.filter((item) => item.action === "create").length,
    validCount: items.length,
    readCount: (rows || []).length,
    priceChanges,
  };
}

export { planLttpExcelImport };
