import { prisma as defaultPrisma } from "../../infra/database/prisma/prisma.client.js";
import { logger } from "../../shared/utils/logger.js";
import { PERMISSIONS } from "../../shared/constants/permissions.js";
import {
  NOTIFICATION_SEVERITY,
  NOTIFICATION_TYPES,
} from "./notifications.constants.js";
import {
  clearDedupeKeys,
  createForRecipients,
  listActiveUnitUsers,
  userHasPermission,
} from "./notifications.service.js";

function ymdOf(value) {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 10);
  const date = new Date(value);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

function ledgerHref(dateYmd) {
  return `/so-sach-bep-an?tab=so-nhap-xuat-lttp&date=${dateYmd}`;
}

function stockHref(dateYmd) {
  return `/so-sach-bep-an?tab=so-theo-doi-lttp&date=${dateYmd}&ngay=${dateYmd}`;
}

function slipHref(kind, dateYmd) {
  const tab = kind === "issue" ? "phieu-xuat-kho" : "phieu-nhap-kho";
  return `/so-sach-bep-an?tab=${tab}&date=${dateYmd}&ngay=${dateYmd}`;
}

function scheduleNotify(task) {
  Promise.resolve()
    .then(task)
    .catch((error) => {
      logger.warn({ err: error }, "Bỏ qua lỗi thông báo nền");
    });
}

async function loadDay(unitId, dateYmd, db) {
  const ledgerDate = new Date(`${dateYmd}T00:00:00.000Z`);
  return db.kitchenLedgerDay.findUnique({
    where: { unitId_ledgerDate: { unitId: Number(unitId), ledgerDate } },
    select: { status: true, lockedAt: true },
  });
}

async function slipCreators(unitId, dateYmd, db) {
  const day = new Date(`${dateYmd}T00:00:00.000Z`);
  const ids = new Set();
  const receipt = await db.kitchenReceiptSlip.findUnique({
    where: { unitId_receiptDate: { unitId: Number(unitId), receiptDate: day } },
    select: { createdById: true },
  });
  if (receipt?.createdById) ids.add(receipt.createdById);
  if (typeof db.kitchenIssueSlip?.findUnique === "function") {
    const issue = await db.kitchenIssueSlip.findUnique({
      where: { unitId_issueDate: { unitId: Number(unitId), issueDate: day } },
      select: { createdById: true },
    });
    if (issue?.createdById) ids.add(issue.createdById);
  }
  if (!ids.size) {
    return [];
  }
  return db.user.findMany({
    where: { id: { in: [...ids] }, deletedAt: null, isActive: true },
  });
}

async function notifySlipPending({ unitId, dateYmd, actorUserId, kind }, db = defaultPrisma) {
  const day = await loadDay(unitId, dateYmd, db);
  if (day?.status === "locked") {
    return [];
  }
  const users = await listActiveUnitUsers(unitId, db);
  const approvers = users.filter((user) => userHasPermission(user, PERMISSIONS.KITCHEN_BOOKS_LOCK));
  const label = kind === "issue" ? "Phiếu xuất kho" : "Phiếu nhập kho";
  return createForRecipients(
    approvers,
    {
      type: NOTIFICATION_TYPES.SLIP_PENDING,
      severity: NOTIFICATION_SEVERITY.WARNING,
      title: `${label} chờ chốt`,
      body: `${label} ngày ${dateYmd} đang chờ chốt sổ.`,
      href: slipHref(kind, dateYmd),
      unitId: Number(unitId),
      actorUserId,
      skipUserId: actorUserId,
      dedupeKey: `slip-pending:${unitId}:${dateYmd}`,
    },
    db,
  );
}

async function notifySlipApproved({ unitId, dateYmd, actorUserId }, db = defaultPrisma) {
  await clearDedupeKeys({ unitId, keys: [`slip-pending:${unitId}:${dateYmd}`] }, db);
  const creators = await slipCreators(unitId, dateYmd, db);
  const users = await listActiveUnitUsers(unitId, db);
  const related = users.filter((user) => userHasPermission(user, PERMISSIONS.KITCHEN_BOOKS_VIEW));
  const recipients = [...creators, ...related];
  return createForRecipients(
    recipients,
    {
      type: NOTIFICATION_TYPES.SLIP_APPROVED,
      severity: NOTIFICATION_SEVERITY.SUCCESS,
      title: "Ngày sổ đã chốt",
      body: `Sổ nhập xuất ngày ${dateYmd} đã được chốt.`,
      href: ledgerHref(dateYmd),
      unitId: Number(unitId),
      actorUserId,
      skipUserId: actorUserId,
      dedupeKey: `slip-approved:${unitId}:${dateYmd}`,
    },
    db,
  );
}

async function notifySlipReturned({ unitId, dateYmd, actorUserId, reason }, db = defaultPrisma) {
  await clearDedupeKeys(
    { unitId, keys: [`slip-approved:${unitId}:${dateYmd}`, `slip-pending:${unitId}:${dateYmd}`] },
    db,
  );
  const creators = await slipCreators(unitId, dateYmd, db);
  const users = await listActiveUnitUsers(unitId, db);
  const related = users.filter((user) => userHasPermission(user, PERMISSIONS.KITCHEN_BOOKS_VIEW));
  const stamp = Date.now();
  return createForRecipients(
    [...creators, ...related],
    {
      type: NOTIFICATION_TYPES.SLIP_RETURNED,
      severity: NOTIFICATION_SEVERITY.WARNING,
      title: "Ngày sổ mở lại",
      body: reason
        ? `Sổ ngày ${dateYmd} về nháp: ${String(reason).slice(0, 200)}`
        : `Sổ ngày ${dateYmd} về nháp.`,
      href: ledgerHref(dateYmd),
      unitId: Number(unitId),
      actorUserId,
      skipUserId: actorUserId,
      dedupeKey: `slip-returned:${unitId}:${dateYmd}:${stamp}`,
    },
    db,
  );
}

function stockAlertsFromDay(day) {
  const alerts = [];
  for (const line of day?.lines || []) {
    const close = Number(line.close);
    const outQty = Number(line.outQty);
    const commodityId = line.commodityId;
    if (!Number.isFinite(close)) continue;
    if (close < 0) {
      alerts.push({
        kind: "negative",
        commodityId,
        name: line.name || "LTTP",
        uom: line.uom || "",
        close,
      });
      continue;
    }
    // ponytail: low = còn dương nhưng không đủ xuất trong ngày; nâng cấp khi có ngưỡng theo đơn vị.
    if (close > 0 && outQty > 0 && close < outQty) {
      alerts.push({
        kind: "low",
        commodityId,
        name: line.name || "LTTP",
        uom: line.uom || "",
        close,
      });
    }
  }
  return alerts;
}

async function notifyStockFromPaperDay({ unitId, dateYmd, day, actorUserId }, db = defaultPrisma) {
  const users = await listActiveUnitUsers(unitId, db);
  const recipients = users.filter((user) => userHasPermission(user, PERMISSIONS.KITCHEN_BOOKS_VIEW));
  const alerts = stockAlertsFromDay(day);
  const activeKeys = [];
  for (const alert of alerts) {
    const prefix = alert.kind === "negative" ? "stock-neg" : "stock-low";
    const dedupeKey = `${prefix}:${unitId}:${alert.commodityId}:${dateYmd}`;
    activeKeys.push(dedupeKey);
    await createForRecipients(
      recipients,
      {
        type: alert.kind === "negative" ? NOTIFICATION_TYPES.STOCK_NEGATIVE : NOTIFICATION_TYPES.STOCK_LOW,
        severity: alert.kind === "negative" ? NOTIFICATION_SEVERITY.ERROR : NOTIFICATION_SEVERITY.WARNING,
        title: alert.kind === "negative" ? "Tồn kho âm" : "Tồn kho thấp",
        body:
          alert.kind === "negative"
            ? `${alert.name} tồn âm ${Math.abs(alert.close)} ${alert.uom} ngày ${dateYmd}.`
            : `${alert.name} còn ${alert.close} ${alert.uom} ngày ${dateYmd}.`,
        href: stockHref(dateYmd),
        unitId: Number(unitId),
        actorUserId,
        dedupeKey,
      },
      db,
    );
  }
  const stale = [];
  for (const line of day?.lines || []) {
    const commodityId = line.commodityId;
    const neg = `stock-neg:${unitId}:${commodityId}:${dateYmd}`;
    const low = `stock-low:${unitId}:${commodityId}:${dateYmd}`;
    if (!activeKeys.includes(neg)) stale.push(neg);
    if (!activeKeys.includes(low)) stale.push(low);
  }
  if (stale.length) {
    await clearDedupeKeys({ unitId, keys: stale }, db);
  }
  return alerts;
}

async function notifyAfterKitchenChange({ unitId, dateYmd, actorUserId, kind, returnedReason }, db) {
  const prisma = db || defaultPrisma;
  if (!unitId || !dateYmd) {
    return;
  }
  const day = await loadDay(unitId, dateYmd, prisma);
  if (returnedReason) {
    await notifySlipReturned({ unitId, dateYmd, actorUserId, reason: returnedReason }, prisma);
  } else if (day?.status === "locked") {
    await notifySlipApproved({ unitId, dateYmd, actorUserId }, prisma);
  } else {
    await notifySlipPending({ unitId, dateYmd, actorUserId, kind }, prisma);
  }
  try {
    const { computePaperStock } = await import("../kitchen-books/kitchen-paper.service.js");
    const month = dateYmd.slice(0, 7);
    const stock = await computePaperStock(unitId, month);
    const paperDay = (stock.days || []).find((row) => row.date === dateYmd);
    if (paperDay) {
      await notifyStockFromPaperDay({ unitId, dateYmd, day: paperDay, actorUserId }, prisma);
    }
  } catch (error) {
    logger.warn({ err: error, unitId, dateYmd }, "Không tính được cảnh báo tồn kho");
  }
}

function queueKitchenNotify(payload) {
  scheduleNotify(() => notifyAfterKitchenChange(payload));
}

function slipCreatedBody({ dateYmd, slipNo, note }) {
  const noteText = String(note || "").trim();
  return noteText
    ? `Ngày ${dateYmd}, số phiếu ${slipNo}. ${noteText}`
    : `Ngày ${dateYmd}, số phiếu ${slipNo}.`;
}

async function notifyLevel2SlipCreated(
  { unitId, dateYmd, slipNo, note, href, actorUserId, title },
  db = defaultPrisma,
) {
  const unit = await db.unit.findUnique({
    where: { id: Number(unitId) },
    select: { id: true, depth: true },
  });
  if (!unit || Number(unit.depth) === 0) {
    return [];
  }
  const users = await listActiveUnitUsers(unit.id, db);
  return createForRecipients(
    users,
    {
      type: NOTIFICATION_TYPES.SLIP_CREATED,
      severity: NOTIFICATION_SEVERITY.INFO,
      title: title || "Phiếu mới",
      body: slipCreatedBody({ dateYmd, slipNo, note }),
      href,
      unitId: unit.id,
      actorUserId,
    },
    db,
  );
}

function queueLevel2SlipCreated(payload) {
  scheduleNotify(() => notifyLevel2SlipCreated(payload));
}

function slipNotifyCopy(kind, { dateYmd, slipNo, note }) {
  const noteText = String(note || "").trim();
  const base = `Ngày ${dateYmd}, số phiếu ${slipNo}.`;
  if (kind === "updated") {
    return { title: "Phiếu xuất LTTP đã sửa", body: noteText ? `${base} ${noteText}` : base };
  }
  if (kind === "deleted") {
    return { title: "Phiếu xuất LTTP đã xóa", body: `${base} Phiếu đã bị xóa.` };
  }
  return { title: "Phiếu xuất LTTP mới", body: slipCreatedBody({ dateYmd, slipNo, note }) };
}

async function notifyNvqlIssueSlip(
  { recipientUnitId, dateYmd, slipId, slipNo, note, actorUserId, kind },
  db = defaultPrisma,
) {
  const unitId = Number(recipientUnitId);
  if (!Number.isInteger(unitId) || unitId <= 0) {
    return [];
  }
  const { resolveNvqlRecipient } = await import("../../shared/users/nvql-recipient.service.js");
  const resolved = await resolveNvqlRecipient(
    { unitId, asOfDate: dateYmd, fallbackCurrent: true },
    db,
  );
  if (!resolved.user) {
    return [];
  }
  const copy = slipNotifyCopy(kind, { dateYmd, slipNo, note });
  const type =
    kind === "updated"
      ? NOTIFICATION_TYPES.SLIP_UPDATED
      : kind === "deleted"
        ? NOTIFICATION_TYPES.SLIP_DELETED
        : NOTIFICATION_TYPES.SLIP_CREATED;
  const href =
    kind === "deleted"
      ? `/thong-bao?slipDeleted=1&slipId=${slipId}`
      : `/lttp-nhap-xuat?tab=lich-su&date=${dateYmd}&slipId=${slipId}`;
  return createForRecipients(
    [resolved.user],
    {
      type,
      severity: kind === "deleted" ? NOTIFICATION_SEVERITY.WARNING : NOTIFICATION_SEVERITY.INFO,
      title: copy.title,
      body: copy.body,
      href,
      unitId,
      actorUserId,
    },
    db,
  );
}

function queueNvqlIssueSlipNotify(payload) {
  scheduleNotify(() => notifyNvqlIssueSlip(payload));
}

async function notifyPriceChanged({ storageUnitId, actorUserId, changes }, db = defaultPrisma) {
  if (!changes?.length) return [];
  const users = await listActiveUnitUsers(storageUnitId, db);
  const admins = users.filter((user) => user?.type?.name === "admin" || user?.type?.name === "superadmin");
  const created = [];
  for (const change of changes) {
    const commodity = await db.lttpCommodity.findUnique({
      where: { id: Number(change.commodityId) },
      select: { id: true, code: true, name: true },
    });
    const label = commodity ? `${commodity.code} ${commodity.name}` : `Mặt hàng #${change.commodityId}`;
    const rows = await createForRecipients(
      admins,
      {
        type: NOTIFICATION_TYPES.PRICE_CHANGED,
        severity: NOTIFICATION_SEVERITY.INFO,
        title: "Đổi giá mặt hàng",
        body: `${label}: ${change.previousPrice ?? "—"} → ${change.newPrice} (áp dụng ${change.effectiveDate}).`,
        href: `/dashboard/lttp/${change.commodityId}`,
        unitId: Number(storageUnitId),
        actorUserId,
      },
      db,
    );
    created.push(...rows);
  }
  return created;
}

function queuePriceChangeNotify(payload) {
  scheduleNotify(() => notifyPriceChanged(payload));
}

async function notifyCommodityChanged({ storageUnitId, actorUserId, commodityId, summary }, db = defaultPrisma) {
  const users = await listActiveUnitUsers(storageUnitId, db);
  const admins = users.filter((user) => user?.type?.name === "admin" || user?.type?.name === "superadmin");
  const commodity = await db.lttpCommodity.findUnique({
    where: { id: Number(commodityId) },
    select: { id: true, code: true, name: true },
  });
  const label = commodity ? `${commodity.code} ${commodity.name}` : `Mặt hàng #${commodityId}`;
  return createForRecipients(
    admins,
    {
      type: NOTIFICATION_TYPES.COMMODITY_CHANGED,
      severity: NOTIFICATION_SEVERITY.INFO,
      title: "Cập nhật mặt hàng",
      body: summary ? `${label}: ${summary}` : `${label} đã được cập nhật.`,
      href: `/dashboard/lttp/${commodityId}`,
      unitId: Number(storageUnitId),
      actorUserId,
    },
    db,
  );
}

function queueCommodityChangeNotify(payload) {
  scheduleNotify(() => notifyCommodityChanged(payload));
}

export {
  notifySlipPending,
  notifySlipApproved,
  notifySlipReturned,
  notifyStockFromPaperDay,
  notifyAfterKitchenChange,
  queueKitchenNotify,
  notifyLevel2SlipCreated,
  queueLevel2SlipCreated,
  notifyNvqlIssueSlip,
  queueNvqlIssueSlipNotify,
  notifyPriceChanged,
  queuePriceChangeNotify,
  notifyCommodityChanged,
  queueCommodityChangeNotify,
  stockAlertsFromDay,
  ymdOf,
};
