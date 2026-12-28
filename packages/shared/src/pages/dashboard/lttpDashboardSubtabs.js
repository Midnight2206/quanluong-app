import { canSeeLttpPartnerPrice } from "./admin/lttpNewtableFilters.js";
import { isLttpCommodityIdParam } from "./lttpDashboardRoutes.js";

/** Khớp `DASHBOARD_LTTP_SUB_ACCESS_KEY` — giữ file này chạy được với `node --test`. */
export const LTTP_SUB_ROUTE_ACCESS_KEY = Object.freeze({
  "food-groups": "dashboard-lttp-food-groups",
  commodities: "dashboard-lttp-commodities",
  suppliers: "dashboard-lttp-suppliers",
  import: "dashboard-lttp-price-tables",
});

export const DASHBOARD_LTTP_SUBTAB_META = Object.freeze([
  { id: "food-groups", label: "Nhóm thực phẩm" },
  { id: "commodities", label: "Mặt hàng" },
  { id: "suppliers", label: "Đối tác" },
  { id: "import", label: "Nhập Excel" },
]);

const DROPDOWN_GAP_PX = 4;
const DROPDOWN_PAD_PX = 8;

/**
 * Cùng điều kiện hiện tab con với AdminLttpPanel, cộng routeAccessKey.
 * Nhập Excel chỉ admin đơn vị cấp 1 (canSeeLttpPartnerPrice).
 */
export function listVisibleLttpDashboardSubtabs({
  user,
  canManageLttpGroups = false,
  canCRead = false,
  canPRead = false,
  canPWrite = false,
  groupsOnly = false,
  routeAccessByKey = {},
} = {}) {
  const canImportExcel = Boolean(canPRead && canPWrite && !groupsOnly && canSeeLttpPartnerPrice(user));
  const show = {
    "food-groups": Boolean(canManageLttpGroups),
    commodities: Boolean((canCRead || (canPRead && canPWrite)) && !groupsOnly),
    suppliers: Boolean(canCRead && !groupsOnly),
    import: canImportExcel,
  };
  return DASHBOARD_LTTP_SUBTAB_META.filter((tab) => {
    if (!show[tab.id]) {
      return false;
    }
    const key = LTTP_SUB_ROUTE_ACCESS_KEY[tab.id];
    return !(key && routeAccessByKey[key] === "forbidden");
  }).map((tab) => ({
    ...tab,
    href: `/dashboard/lttp/${tab.id}`,
    routeAccessKey: LTTP_SUB_ROUTE_ACCESS_KEY[tab.id],
  }));
}

export function resolveLttpDashboardSubtabId(pathname) {
  const match = String(pathname ?? "").match(/^\/dashboard\/lttp(?:\/([^/?#]+))?/);
  if (!match) {
    return null;
  }
  const raw = match[1] ? decodeURIComponent(match[1]) : "";
  if (!raw) {
    return null;
  }
  if (isLttpCommodityIdParam(raw)) {
    return "commodities";
  }
  return DASHBOARD_LTTP_SUBTAB_META.some((tab) => tab.id === raw) ? raw : null;
}

export function formatLttpDashboardTabLabel(pathname) {
  const subId = resolveLttpDashboardSubtabId(pathname);
  const sub = DASHBOARD_LTTP_SUBTAB_META.find((tab) => tab.id === subId);
  return sub ? `Bảng giá LTTP/${sub.label}` : "Bảng giá LTTP";
}

export function placeFixedDropdown({
  triggerRect,
  menuWidth,
  menuHeight,
  viewportWidth,
  viewportHeight,
  gap = DROPDOWN_GAP_PX,
  padding = DROPDOWN_PAD_PX,
} = {}) {
  const width = Math.max(0, Number(menuWidth) || 0);
  const height = Math.max(0, Number(menuHeight) || 0);
  const vw = Math.max(0, Number(viewportWidth) || 0);
  const vh = Math.max(0, Number(viewportHeight) || 0);
  let top = Number(triggerRect?.bottom ?? 0) + gap;
  if (top + height > vh - padding) {
    const above = Number(triggerRect?.top ?? 0) - gap - height;
    top = above >= padding ? above : Math.max(padding, vh - padding - height);
  }
  let left = Number(triggerRect?.left ?? 0);
  if (left + width > vw - padding) {
    left = vw - padding - width;
  }
  if (left < padding) {
    left = padding;
  }
  return { top, left };
}
