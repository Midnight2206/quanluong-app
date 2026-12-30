import { prisma as defaultPrisma } from "../../infra/database/prisma/prisma.client.js";
import {
  firstOfMonthDate,
  previousYearMonth,
} from "./user-unit-term.js";
import { resolveNvqlStartMonth } from "./nvql-term.js";

const NVQL_USER_SELECT = {
  id: true,
  username: true,
  unitId: true,
  isActive: true,
  deletedAt: true,
  type: { select: { name: true } },
  profile: { select: { fullName: true, rankAbbr: true, department: true } },
};

function dbOf(db) {
  return db || defaultPrisma;
}

async function unitHasNvqlHistory(unitId, db) {
  const row = await dbOf(db).nvqlTerm.findFirst({
    where: { unitId: Number(unitId) },
    select: { id: true },
  });
  return Boolean(row);
}

async function findNvqlTermForUnitAtMonth(unitId, yearMonth, db) {
  const asOf = firstOfMonthDate(yearMonth);
  if (!asOf) {
    return null;
  }
  const terms = await dbOf(db).nvqlTerm.findMany({
    where: {
      unitId: Number(unitId),
      startDate: { lte: asOf },
      OR: [{ endDate: null }, { endDate: { gte: asOf } }],
    },
    include: { user: { select: NVQL_USER_SELECT } },
    orderBy: { startDate: "desc" },
  });
  return terms.find((term) => term.user && term.user.deletedAt == null) ?? null;
}

async function closeOpenNvqlTerms({ userId, unitId, fromYearMonth }, db) {
  const endMonth = previousYearMonth(fromYearMonth);
  const endDate = firstOfMonthDate(endMonth);
  if (!endDate) {
    return 0;
  }
  const where = {
    endDate: null,
    ...(userId != null ? { userId: Number(userId) } : {}),
    ...(unitId != null ? { unitId: Number(unitId) } : {}),
  };
  const open = await dbOf(db).nvqlTerm.findMany({ where, select: { id: true } });
  for (const term of open) {
    await dbOf(db).nvqlTerm.update({
      where: { id: term.id },
      data: { endDate },
    });
  }
  return open.length;
}

async function openNvqlTerm({ userId, unitId, startYearMonth }, db) {
  const startDate = firstOfMonthDate(startYearMonth);
  if (!startDate) {
    return null;
  }
  return dbOf(db).nvqlTerm.create({
    data: {
      userId: Number(userId),
      unitId: Number(unitId),
      startDate,
      endDate: null,
    },
  });
}

async function assignNvqlTerm(
  { userId, unitId, yearMonth, isTransfer = false, confirmReplace = false, userTypeId },
  db,
) {
  const prisma = dbOf(db);
  const hasHistory = await unitHasNvqlHistory(unitId, prisma);
  const startMonth = resolveNvqlStartMonth({
    hasHistory,
    requestedMonth: yearMonth,
    isTransfer,
  });
  const conflictTerm = await findNvqlTermForUnitAtMonth(unitId, startMonth, prisma);
  if (conflictTerm && Number(conflictTerm.userId) !== Number(userId)) {
    if (conflictTerm.endDate != null) {
      return { conflict: conflictTerm.user, startMonth, historical: true };
    }
    if (!confirmReplace) {
      return { conflict: conflictTerm.user, startMonth };
    }
    await closeOpenNvqlTerms(
      { userId: conflictTerm.userId, unitId, fromYearMonth: yearMonth },
      prisma,
    );
    if (conflictTerm.user?.type?.name === "nvql" && userTypeId) {
      await prisma.user.update({
        where: { id: Number(conflictTerm.userId) },
        data: { typeId: Number(userTypeId) },
      });
    }
  }
  await closeOpenNvqlTerms({ userId, fromYearMonth: startMonth }, prisma);
  const stillOpen = await findNvqlTermForUnitAtMonth(unitId, startMonth, prisma);
  if (stillOpen && Number(stillOpen.userId) === Number(userId)) {
    return { conflict: null, startMonth, term: stillOpen };
  }
  const term = await openNvqlTerm({ userId, unitId, startYearMonth: startMonth }, prisma);
  return { conflict: null, startMonth, term };
}

export {
  NVQL_USER_SELECT,
  unitHasNvqlHistory,
  findNvqlTermForUnitAtMonth,
  closeOpenNvqlTerms,
  openNvqlTerm,
  assignNvqlTerm,
};
