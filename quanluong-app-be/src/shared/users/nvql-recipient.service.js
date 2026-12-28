import { prisma as defaultPrisma } from "../../infra/database/prisma/prisma.client.js";
import {
  currentYearMonth,
  firstOfMonthDate,
  resolveUnitIdAtDate,
  yearMonthFromDate,
} from "./user-unit-term.js";

const NVQL_TYPE_NAME = "nvql";

function dbOf(db) {
  return db || defaultPrisma;
}

function displayName(user) {
  const full = String(user?.profile?.fullName ?? "").trim();
  if (full) {
    return full;
  }
  return String(user?.username ?? "").trim();
}

async function loadNvqlUsers(db) {
  return dbOf(db).user.findMany({
    where: {
      deletedAt: null,
      isActive: true,
      type: { name: NVQL_TYPE_NAME },
    },
    select: {
      id: true,
      username: true,
      unitId: true,
      profile: { select: { fullName: true, rankAbbr: true, department: true } },
      userUnitTerms: { select: { unitId: true, effectiveDate: true } },
    },
  });
}

function unitIdOfNvqlAtMonth(user, yearMonth) {
  const asOf = firstOfMonthDate(yearMonth);
  if (Array.isArray(user.userUnitTerms) && user.userUnitTerms.length > 0) {
    return resolveUnitIdAtDate(user.userUnitTerms, asOf);
  }
  return user.unitId != null ? Number(user.unitId) : null;
}

async function findNvqlForUnitAtMonth(unitId, yearMonth, db) {
  const uid = Number(unitId);
  const ym = yearMonth || currentYearMonth();
  if (!Number.isInteger(uid) || uid <= 0) {
    return null;
  }
  const users = await loadNvqlUsers(db);
  const matches = users.filter((user) => unitIdOfNvqlAtMonth(user, ym) === uid);
  return matches[0] ?? null;
}

async function findCurrentNvqlForUnit(unitId, db) {
  return findNvqlForUnitAtMonth(unitId, currentYearMonth(), db);
}

async function resolveNvqlRecipient({ unitId, asOfDate, fallbackCurrent = false }, db) {
  const ym = yearMonthFromDate(asOfDate) || currentYearMonth();
  const atMonth = await findNvqlForUnitAtMonth(unitId, ym, db);
  if (atMonth) {
    return { user: atMonth, name: displayName(atMonth), source: "month" };
  }
  if (fallbackCurrent) {
    const current = await findCurrentNvqlForUnit(unitId, db);
    if (current) {
      return { user: current, name: displayName(current), source: "current" };
    }
  }
  return { user: null, name: "", source: null };
}

export {
  NVQL_TYPE_NAME,
  displayName,
  findNvqlForUnitAtMonth,
  findCurrentNvqlForUnit,
  resolveNvqlRecipient,
  unitIdOfNvqlAtMonth,
};
