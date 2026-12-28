import { prisma as defaultPrisma } from "../../infra/database/prisma/prisma.client.js";
import {
  currentYearMonth,
  firstOfMonthDate,
  originYearMonthFromCreatedAt,
  resolveUnitIdAtDate,
} from "./user-unit-term.js";

function dbOf(db) {
  return db || defaultPrisma;
}

async function listTermsForUser(userId, db) {
  return dbOf(db).userUnitTerm.findMany({
    where: { userId: Number(userId) },
    orderBy: { effectiveDate: "asc" },
    include: { unit: { select: { id: true, name: true, depth: true } } },
  });
}

async function upsertUserUnitTerm({ userId, unitId, yearMonth }, db) {
  const effectiveDate = firstOfMonthDate(yearMonth);
  if (!effectiveDate) {
    return null;
  }
  return dbOf(db).userUnitTerm.upsert({
    where: {
      userId_effectiveDate: {
        userId: Number(userId),
        effectiveDate,
      },
    },
    create: {
      userId: Number(userId),
      unitId: Number(unitId),
      effectiveDate,
    },
    update: {
      unitId: Number(unitId),
    },
  });
}

async function ensureOriginUserUnitTerm(user, db) {
  if (!user?.id || user.unitId == null) {
    return null;
  }
  const yearMonth = originYearMonthFromCreatedAt(user.createdAt);
  const existing = await dbOf(db).userUnitTerm.findFirst({
    where: { userId: Number(user.id) },
    select: { id: true },
  });
  if (existing) {
    return existing;
  }
  return upsertUserUnitTerm(
    { userId: user.id, unitId: user.unitId, yearMonth },
    db,
  );
}

async function resolveUserUnitIdAtMonth(userId, yearMonth, db) {
  const terms = await dbOf(db).userUnitTerm.findMany({
    where: { userId: Number(userId) },
    select: { unitId: true, effectiveDate: true },
  });
  const asOf = firstOfMonthDate(yearMonth) || firstOfMonthDate(currentYearMonth());
  return resolveUnitIdAtDate(terms, asOf);
}

async function syncUserUnitIdToCurrentMonth(userId, db) {
  const prisma = dbOf(db);
  const user = await prisma.user.findUnique({
    where: { id: Number(userId) },
    select: { id: true, unitId: true, createdAt: true },
  });
  if (!user) {
    return null;
  }
  await ensureOriginUserUnitTerm(user, prisma);
  const effectiveUnitId = await resolveUserUnitIdAtMonth(user.id, currentYearMonth(), prisma);
  if (effectiveUnitId != null && Number(user.unitId) !== Number(effectiveUnitId)) {
    await prisma.user.update({
      where: { id: user.id },
      data: { unitId: effectiveUnitId },
    });
    return effectiveUnitId;
  }
  return user.unitId;
}

async function syncUsersUnitIdToCurrentMonth(userIds, db) {
  const ids = [...new Set((userIds ?? []).map(Number).filter((id) => id > 0))];
  for (const id of ids) {
    await syncUserUnitIdToCurrentMonth(id, db);
  }
}

export {
  listTermsForUser,
  upsertUserUnitTerm,
  ensureOriginUserUnitTerm,
  resolveUserUnitIdAtMonth,
  syncUserUnitIdToCurrentMonth,
  syncUsersUnitIdToCurrentMonth,
};
