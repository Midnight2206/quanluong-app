import { getDraft, setDraft } from "../../../lib/clientPersist/drafts.js";

export const NEWTABLE_FILTER_DEBOUNCE_MS = 300;
export const NEWTABLE_FILTER_DRAFT_TYPE = "lttp-newtable-filters";

export const EMPTY_NEWTABLE_FILTERS = Object.freeze({
  groupId: "",
  supplierId: "",
  name: "",
  code: "",
});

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

export function normalizeNewtableFilters(raw) {
  const name = String(raw?.name ?? "");
  const code = String(raw?.code ?? "");
  if (name.trim()) {
    return { groupId: "", supplierId: "", name, code: "" };
  }
  if (code.trim()) {
    return { groupId: "", supplierId: "", name: "", code };
  }
  return {
    groupId: raw?.groupId != null && raw.groupId !== "" ? String(raw.groupId) : "",
    supplierId: raw?.supplierId != null && raw.supplierId !== "" ? String(raw.supplierId) : "",
    name: "",
    code: "",
  };
}

export async function saveNewtableFilters({ userId, unitId, filters }) {
  try {
    await setDraft({
      userId,
      draftType: NEWTABLE_FILTER_DRAFT_TYPE,
      unitId,
      payload: normalizeNewtableFilters(filters),
    });
  } catch {
    /* ponytail: IDB blocked — keep in-memory filters only */
  }
}

export async function loadNewtableFilters({ userId, unitId }) {
  try {
    const record = await getDraft({
      userId,
      draftType: NEWTABLE_FILTER_DRAFT_TYPE,
      unitId,
    });
    return record ? normalizeNewtableFilters(record) : { ...EMPTY_NEWTABLE_FILTERS };
  } catch {
    return { ...EMPTY_NEWTABLE_FILTERS };
  }
}

/** Display gate only. Backend `canViewLttpPartnerPrice` is the authority. */
function isLevel1UnitDepth(depth) {
  if (typeof depth === "string") {
    return depth.trim() === "0";
  }
  return Number.isInteger(depth) && depth === 0;
}

export function canSeeLttpPartnerPrice(user) {
  if (user?.type?.name === "superadmin") return true;
  return user?.type?.name === "admin" && isLevel1UnitDepth(user?.unit?.depth);
}
