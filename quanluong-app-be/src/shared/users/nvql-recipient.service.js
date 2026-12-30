import { prisma as defaultPrisma } from "../../infra/database/prisma/prisma.client.js";
import { currentYearMonth, yearMonthFromDate } from "./user-unit-term.js";
import { findNvqlTermForUnitAtMonth } from "./nvql-term.service.js";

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

async function findNvqlForUnitAtMonth(unitId, yearMonth, db) {
  const uid = Number(unitId);
  const ym = yearMonth || currentYearMonth();
  if (!Number.isInteger(uid) || uid <= 0) {
    return null;
  }
  const term = await findNvqlTermForUnitAtMonth(uid, ym, db);
  return term?.user ?? null;
}

async function findCurrentNvqlForUnit(unitId, db) {
  const uid = Number(unitId);
  if (!Number.isInteger(uid) || uid <= 0) {
    return null;
  }
  return dbOf(db).user.findFirst({
    where: {
      unitId: uid,
      deletedAt: null,
      isActive: true,
      type: { name: NVQL_TYPE_NAME },
    },
    select: {
      id: true,
      username: true,
      unitId: true,
      profile: { select: { fullName: true, rankAbbr: true, department: true } },
    },
  });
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
};
