const FALLBACK = Object.freeze({
  known: false,
  groupId: "other",
  label: "Khác",
  icon: "Bell",
  tone: "muted",
});

const TYPE_PRESENTATION = Object.freeze({
  "slip.pending": Object.freeze({
    known: true,
    groupId: "slips",
    label: "Chờ chốt",
    icon: "FileClock",
    tone: "warning",
  }),
  "slip.approved": Object.freeze({
    known: true,
    groupId: "slips",
    label: "Đã chốt",
    icon: "CircleCheck",
    tone: "success",
  }),
  "slip.returned": Object.freeze({
    known: true,
    groupId: "slips",
    label: "Mở lại",
    icon: "Undo2",
    tone: "warning",
  }),
  "slip.created": Object.freeze({
    known: true,
    groupId: "slips",
    label: "Phiếu mới",
    icon: "FilePlus",
    tone: "info",
  }),
  "slip.updated": Object.freeze({
    known: true,
    groupId: "slips",
    label: "Phiếu sửa",
    icon: "FilePlus",
    tone: "info",
  }),
  "slip.deleted": Object.freeze({
    known: true,
    groupId: "slips",
    label: "Phiếu xóa",
    icon: "FileClock",
    tone: "warning",
  }),
  "stock.negative": Object.freeze({
    known: true,
    groupId: "stock",
    label: "Tồn âm",
    icon: "PackageX",
    tone: "destructive",
  }),
  "stock.low": Object.freeze({
    known: true,
    groupId: "stock",
    label: "Sắp hết",
    icon: "PackageMinus",
    tone: "warning",
  }),
  "price.changed": Object.freeze({
    known: true,
    groupId: "price",
    label: "Đổi giá",
    icon: "BadgeDollarSign",
    tone: "info",
  }),
  "commodity.changed": Object.freeze({
    known: true,
    groupId: "price",
    label: "Mặt hàng",
    icon: "BadgeDollarSign",
    tone: "info",
  }),
  broadcast: Object.freeze({
    known: true,
    groupId: "broadcast",
    label: "Chung",
    icon: "Megaphone",
    tone: "primary",
  }),
});

const NOTIFICATION_GROUPS = Object.freeze([
  Object.freeze({ id: "all", label: "Tất cả", icon: "Bell" }),
  Object.freeze({ id: "slips", label: "Phiếu / sổ", icon: "FilePlus" }),
  Object.freeze({ id: "stock", label: "Tồn kho", icon: "PackageX" }),
  Object.freeze({ id: "price", label: "Giá", icon: "BadgeDollarSign" }),
  Object.freeze({ id: "broadcast", label: "Chung", icon: "Megaphone" }),
  Object.freeze({ id: "other", label: "Khác", icon: "Bell" }),
]);

const TONE_CLASS = Object.freeze({
  warning: "bg-warning/15 text-warning",
  success: "bg-success/15 text-success",
  destructive: "bg-destructive/15 text-destructive",
  info: "bg-info/15 text-info",
  primary: "bg-primary/15 text-primary",
  muted: "bg-muted text-foreground",
});

function presentNotification(type) {
  return TYPE_PRESENTATION[String(type || "")] || FALLBACK;
}

function notificationToneClass(tone) {
  return TONE_CLASS[tone] || TONE_CLASS.muted;
}

function filterNotificationsByGroup(items, groupId) {
  const list = Array.isArray(items) ? items : [];
  if (!groupId || groupId === "all") {
    return list;
  }
  return list.filter((item) => presentNotification(item?.type).groupId === groupId);
}

function visibleNotificationGroups(items) {
  const hasOther = (Array.isArray(items) ? items : []).some(
    (item) => presentNotification(item?.type).groupId === "other",
  );
  return NOTIFICATION_GROUPS.filter((group) => group.id !== "other" || hasOther);
}

export {
  NOTIFICATION_GROUPS,
  TYPE_PRESENTATION,
  presentNotification,
  notificationToneClass,
  filterNotificationsByGroup,
  visibleNotificationGroups,
};
