/** Tab tĩnh còn trên điều hướng `/dashboard/lttp/:sub`. */
export const DASHBOARD_LTTP_SUB_PATHS = [
  "food-groups",
  "commodities",
  "suppliers",
  "import",
];

export const LTTP_SUB_ORDER = [
  "food-groups",
  "commodities",
  "suppliers",
  "import",
];

/** Tab đã gỡ khỏi điều hướng — URL cũ không được để 404. */
export const LTTP_REMOVED_SUB_PATHS = ["items", "tables", "effective", "newtable"];

export function isLttpCommodityIdParam(value) {
  return /^\d+$/.test(String(value ?? "").trim());
}

export function lttpCommodityHref(id) {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) {
    return "/dashboard/lttp/commodities";
  }
  return `/dashboard/lttp/${n}`;
}

/**
 * @param {{ sub?: string|null, commodityId?: string|null }} input
 * @returns {string|null} path đích, hoặc null nếu giữ nguyên route.
 */
export function resolveLttpDashboardRedirect({ sub, commodityId } = {}) {
  const key = String(sub ?? "").trim();
  if (key === "items") {
    if (isLttpCommodityIdParam(commodityId)) {
      return lttpCommodityHref(commodityId);
    }
    return "/dashboard/lttp/commodities";
  }
  if (key === "tables" || key === "effective" || key === "newtable") {
    return "/dashboard/lttp/commodities";
  }
  return null;
}

export function getLttpItemPageMeta(commodityId) {
  const id = isLttpCommodityIdParam(commodityId) ? String(commodityId).trim() : "";
  return {
    title: id ? `LTTP — Mặt hàng #${id}` : "LTTP — Mặt hàng",
    description: "Chi tiết mặt hàng LTTP, thuộc tính, giá và lịch sử đổi giá.",
  };
}
