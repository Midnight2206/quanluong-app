import { prisma as defaultPrisma } from "../../infra/database/prisma/prisma.client.js";
import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";
import { logger } from "../../shared/utils/logger.js";
import { emitNotificationToUser } from "./notifications.realtime.js";
import { mapNotification, safeHref } from "./notifications.mapper.js";
import {
  BODY_MAX,
  LIST_DEFAULT_LIMIT,
  NOTIFICATION_SEVERITY,
  NOTIFICATION_TYPES,
  TITLE_MAX,
} from "./notifications.constants.js";

function dbOf(db) {
  return db || defaultPrisma;
}

function clip(value, max) {
  return String(value || "").trim().slice(0, max);
}

function userPermissionCodes(user) {
  const codes = new Set();
  for (const row of user?.type?.permissions || []) {
    const code = row?.permission?.code || row?.code;
    if (code) codes.add(code);
  }
  for (const row of user?.jobTitle?.permissions || []) {
    const code = row?.permission?.code || row?.code;
    if (code) codes.add(code);
  }
  return codes;
}

function userHasPermission(user, code) {
  if (user?.type?.name === "superadmin") {
    return true;
  }
  return userPermissionCodes(user).has(code);
}

const UNIT_USER_INCLUDE = {
  type: { include: { permissions: { include: { permission: true } } } },
  jobTitle: { include: { permissions: { include: { permission: true } } } },
};

async function listActiveUnitUsers(unitId, db) {
  return dbOf(db).user.findMany({
    where: {
      unitId: Number(unitId),
      deletedAt: null,
      isActive: true,
      registrationStatus: "APPROVED",
    },
    include: UNIT_USER_INCLUDE,
  });
}

async function createForRecipients(recipients, payload, db) {
  const prisma = dbOf(db);
  const created = [];
  const title = clip(payload.title, TITLE_MAX);
  const body = clip(payload.body, BODY_MAX);
  const href = safeHref(payload.href);
  const dedupeKey = payload.dedupeKey ? clip(payload.dedupeKey, 191) : null;
  for (const user of recipients) {
    if (!user?.id) continue;
    if (payload.skipUserId && Number(user.id) === Number(payload.skipUserId)) continue;
    try {
      if (dedupeKey) {
        const existing = await prisma.notification.findUnique({
          where: {
            recipientUserId_dedupeKey: {
              recipientUserId: user.id,
              dedupeKey,
            },
          },
        });
        if (existing) {
          continue;
        }
      }
      const row = await prisma.notification.create({
        data: {
          recipientUserId: user.id,
          actorUserId: payload.actorUserId ?? null,
          unitId: payload.unitId ?? user.unitId ?? null,
          type: payload.type,
          severity: payload.severity || NOTIFICATION_SEVERITY.INFO,
          title,
          body,
          href,
          dedupeKey,
        },
      });
      const mapped = mapNotification(row);
      created.push(mapped);
      emitNotificationToUser(user.id, mapped);
    } catch (error) {
      if (error?.code === "P2002") {
        continue;
      }
      logger.warn({ err: error, userId: user.id, type: payload.type }, "Không tạo được thông báo");
    }
  }
  return created;
}

async function listNotifications(userId, query = {}, db) {
  const prisma = dbOf(db);
  const limit = query.limit || LIST_DEFAULT_LIMIT;
  const where = {
    recipientUserId: Number(userId),
    ...(query.unreadOnly ? { readAt: null } : {}),
    ...(query.beforeId ? { id: { lt: Number(query.beforeId) } } : {}),
  };
  const rows = await prisma.notification.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
  });
  const unreadCount = await prisma.notification.count({
    where: { recipientUserId: Number(userId), readAt: null },
  });
  return {
    items: rows.map(mapNotification),
    unreadCount,
  };
}

async function markNotificationRead(userId, notificationId, db) {
  const prisma = dbOf(db);
  const existing = await prisma.notification.findFirst({
    where: { id: Number(notificationId), recipientUserId: Number(userId) },
  });
  if (!existing) {
    throw new AppError({
      message: "Không tìm thấy thông báo",
      statusCode: 404,
      code: ERROR_CODES.NOT_FOUND,
    });
  }
  if (existing.readAt) {
    return mapNotification(existing);
  }
  const updated = await prisma.notification.update({
    where: { id: existing.id },
    data: { readAt: new Date() },
  });
  return mapNotification(updated);
}

async function markAllNotificationsRead(userId, db) {
  const prisma = dbOf(db);
  const result = await prisma.notification.updateMany({
    where: { recipientUserId: Number(userId), readAt: null },
    data: { readAt: new Date() },
  });
  return { updated: result.count };
}

function assertBroadcastActor(actor) {
  const typeName = actor?.type?.name;
  if (typeName === "superadmin") {
    return "superadmin";
  }
  if (typeName === "admin" && actor?.unitId) {
    return "admin";
  }
  throw new AppError({
    message: "Bạn không được gửi thông báo",
    statusCode: 403,
    code: ERROR_CODES.FORBIDDEN,
  });
}

async function resolveBroadcastRecipients(actor, payload, db) {
  const prisma = dbOf(db);
  const role = assertBroadcastActor(actor);
  if (role === "admin") {
    if (payload.allUnits) {
      throw new AppError({
        message: "Quản trị đơn vị chỉ gửi trong đơn vị của mình",
        statusCode: 403,
        code: ERROR_CODES.FORBIDDEN,
      });
    }
    const requested = (payload.unitIds || []).map(Number).filter((id) => id > 0);
    if (requested.some((id) => id !== Number(actor.unitId))) {
      throw new AppError({
        message: "Quản trị đơn vị chỉ gửi trong đơn vị của mình",
        statusCode: 403,
        code: ERROR_CODES.FORBIDDEN,
      });
    }
    return listActiveUnitUsers(actor.unitId, prisma);
  }

  if (payload.allUnits) {
    return prisma.user.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        registrationStatus: "APPROVED",
      },
      include: UNIT_USER_INCLUDE,
    });
  }

  if (!(payload.unitIds || []).length) {
    throw new AppError({
      message: "Chọn đơn vị nhận hoặc gửi toàn hệ thống",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }

  const unitIds = [...new Set(payload.unitIds.map(Number))];
  return prisma.user.findMany({
    where: {
      unitId: { in: unitIds },
      deletedAt: null,
      isActive: true,
      registrationStatus: "APPROVED",
    },
    include: UNIT_USER_INCLUDE,
  });
}

async function broadcastNotifications(actor, payload, db) {
  const recipients = await resolveBroadcastRecipients(actor, payload, db);
  const created = await createForRecipients(
    recipients,
    {
      type: NOTIFICATION_TYPES.BROADCAST,
      severity: NOTIFICATION_SEVERITY.INFO,
      title: payload.title,
      body: payload.body,
      href: payload.href || "/thong-bao",
      actorUserId: actor.id,
      unitId: actor.type?.name === "admin" ? actor.unitId : null,
      skipUserId: actor.id,
    },
    db,
  );
  return { sent: created.length };
}

async function clearDedupeKeys({ unitId, keys }, db) {
  if (!keys?.length) {
    return 0;
  }
  const result = await dbOf(db).notification.deleteMany({
    where: {
      unitId: Number(unitId),
      dedupeKey: { in: keys },
    },
  });
  return result.count;
}

export {
  createForRecipients,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  broadcastNotifications,
  listActiveUnitUsers,
  userHasPermission,
  clearDedupeKeys,
  assertBroadcastActor,
};
