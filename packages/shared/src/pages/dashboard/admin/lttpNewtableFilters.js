export const NEWTABLE_FILTER_DEBOUNCE_MS = 300;

export function applyNewtableFilterChange(prev, { field, value }) {
  const next = {
    groupId: prev.groupId ?? "",
    supplierId: prev.supplierId ?? "",
    name: prev.name ?? "",
    code: prev.code ?? "",
  };
  if (field === "name") {
    return { groupId: "", supplierId: "", name: value, code: "" };
  }
  if (field === "code") {
    return { groupId: "", supplierId: "", name: "", code: value };
  }
  if (field === "groupId" || field === "supplierId") {
    return { ...next, [field]: value };
  }
  return next;
}

export function hasNewtableFilter(filters) {
  return Boolean(
    filters.groupId ||
      filters.supplierId ||
      String(filters.name || "").trim() ||
      String(filters.code || "").trim(),
  );
}

export function matchNewtableRow(row, commodity, filters) {
  if (filters.groupId && Number(commodity?.groupId) !== Number(filters.groupId)) return false;
  if (
    filters.supplierId &&
    Number(commodity?.defaultLttpSupplier?.id) !== Number(filters.supplierId)
  ) {
    return false;
  }
  const name = String(filters.name || "").trim().toLowerCase();
  if (name && !String(row.name || "").toLowerCase().includes(name)) return false;
  const code = String(filters.code || "").trim().toLowerCase();
  if (code && !String(row.code || "").toLowerCase().includes(code)) return false;
  return true;
}

/** Display gate only. Backend `canViewLttpPartnerPrice` is the authority. */
export function canSeeLttpPartnerPrice(user) {
  if (user?.type?.name === "superadmin") return true;
  return user?.type?.name === "admin" && Number(user?.unit?.depth) === 0;
}
