export const LTTP_ITEM_BACK_FALLBACK = "/dashboard/lttp/newtable";

function referrerIsSameOrigin(referrer, currentOrigin) {
  // SPA client navigations keep the original document.referrer, which is often empty.
  // Empty + history.length > 1 is treated as in-app so Quay lại can return to newtable,
  // commodities, or thong-bao. Direct new-tab opens usually have history.length === 1.
  if (!referrer) {
    return true;
  }
  try {
    return new URL(referrer).origin === currentOrigin;
  } catch {
    return false;
  }
}

/**
 * History back when the item page was opened from inside the app.
 * Direct opens (no in-app history, or an external referrer) fall back to newtable.
 */
export function resolveLttpItemBack({
  historyLength = 0,
  referrer = "",
  currentOrigin = "",
} = {}) {
  if (Number(historyLength) > 1 && referrerIsSameOrigin(referrer, currentOrigin)) {
    return { action: "back" };
  }
  return { action: "fallback", href: LTTP_ITEM_BACK_FALLBACK };
}
