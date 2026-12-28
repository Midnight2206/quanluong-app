const NOTIFICATIONS_MODULE_NAME = "notifications";

const NOTIFICATION_TYPES = Object.freeze({
  SLIP_PENDING: "slip.pending",
  SLIP_APPROVED: "slip.approved",
  SLIP_RETURNED: "slip.returned",
  STOCK_NEGATIVE: "stock.negative",
  STOCK_LOW: "stock.low",
  SLIP_CREATED: "slip.created",
  SLIP_UPDATED: "slip.updated",
  SLIP_DELETED: "slip.deleted",
  PRICE_CHANGED: "price.changed",
  COMMODITY_CHANGED: "commodity.changed",
  BROADCAST: "broadcast",
});

const NOTIFICATION_SEVERITY = Object.freeze({
  INFO: "info",
  SUCCESS: "success",
  WARNING: "warning",
  ERROR: "error",
});

const NOTIFICATIONS_PERMISSIONS = Object.freeze({
  BROADCAST: "notifications.broadcast",
});

const LIST_DEFAULT_LIMIT = 30;
const LIST_MAX_LIMIT = 100;
const TITLE_MAX = 191;
const BODY_MAX = 500;
const HREF_MAX = 255;

export {
  NOTIFICATIONS_MODULE_NAME,
  NOTIFICATION_TYPES,
  NOTIFICATION_SEVERITY,
  NOTIFICATIONS_PERMISSIONS,
  LIST_DEFAULT_LIMIT,
  LIST_MAX_LIMIT,
  TITLE_MAX,
  BODY_MAX,
  HREF_MAX,
};
