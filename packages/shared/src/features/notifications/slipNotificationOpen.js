export function slipIdFromNotification(item) {
  const href = String(item?.href || "");
  const match = href.match(/[?&]slipId=(\d+)/);
  if (!match) {
    return null;
  }
  const id = Number(match[1]);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function slipNotificationAction(item) {
  const type = String(item?.type || "");
  if (type === "slip.deleted") {
    return { kind: "deleted", slipId: slipIdFromNotification(item) };
  }
  if (type === "slip.created" || type === "slip.updated") {
    const slipId = slipIdFromNotification(item);
    if (slipId) {
      return { kind: "pdf", slipId };
    }
  }
  return { kind: "navigate" };
}
