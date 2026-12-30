import { prisma as defaultPrisma } from "../../infra/database/prisma/prisma.client.js";
import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";
import {
  firstOfMonthDate,
  previousYearMonth,
  yearMonthFromDate,
  currentYearMonth,
} from "./user-unit-term.js";
import { resolveStorekeeperStartMonth, isLevel1Depth } from "./storekeeper-term.js";
import { getLevel1UnitId } from "../units/unit-level.helpers.js";

const STOREKEEPER_USER_SELECT = {
  id: true,
  username: true,
  unitId: true,
  isActive: true,
  deletedAt: true,
  type: { select: { name: true } },
  profile: {
    select: {
      fullName: true,
      rankAbbr: true,
      rankFull: true,
      signatureUrl: true,
    },
  },
};

function dbOf(db) {
  return db || defaultPrisma;
}

function displayNameFromUser(user) {
  const full = String(user?.profile?.fullName ?? "").trim();
  if (full) return full;
  return String(user?.username ?? "").trim();
}

function signatureNameFromUser(user) {
  const name = displayNameFromUser(user);
  if (!name) return "";
  const rank = String(user?.profile?.rankAbbr ?? "").trim();
  return [rank, name].filter(Boolean).join(" ");
}

async function resolveLevel1UnitId(unitId, db) {
  const uid = Number(unitId);
  if (!Number.isInteger(uid) || uid <= 0) {
    return null;
  }
  const unit = await dbOf(db).unit.findUnique({
    where: { id: uid },
    select: { id: true, depth: true },
  });
  if (!unit) {
    return null;
  }
  if (isLevel1Depth(unit.depth)) {
    return unit.id;
  }
  try {
    return await getLevel1UnitId(uid);
  } catch {
    return null;
  }
}

async function unitHasStorekeeperHistory(unitId, db) {
  const row = await dbOf(db).lttpWarehouseStorekeeperTerm.findFirst({
    where: { unitId: Number(unitId) },
    select: { id: true },
  });
  return Boolean(row);
}

async function findStorekeeperTermForUnitAtMonth(unitId, yearMonth, db) {
  const asOf = firstOfMonthDate(yearMonth);
  if (!asOf) {
    return null;
  }
  const terms = await dbOf(db).lttpWarehouseStorekeeperTerm.findMany({
    where: {
      unitId: Number(unitId),
      startDate: { lte: asOf },
      OR: [{ endDate: null }, { endDate: { gte: asOf } }],
    },
    include: { user: { select: STOREKEEPER_USER_SELECT } },
    orderBy: { startDate: "desc" },
  });
  return terms.find((term) => term.user && term.user.deletedAt == null) ?? null;
}

async function closeOpenStorekeeperTerms({ userId, unitId, fromYearMonth }, db) {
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
  const open = await dbOf(db).lttpWarehouseStorekeeperTerm.findMany({
    where,
    select: { id: true },
  });
  for (const term of open) {
    await dbOf(db).lttpWarehouseStorekeeperTerm.update({
      where: { id: term.id },
      data: { endDate },
    });
  }
  return open.length;
}

async function openStorekeeperTerm({ userId, unitId, startYearMonth }, db) {
  const startDate = firstOfMonthDate(startYearMonth);
  if (!startDate) {
    return null;
  }
  return dbOf(db).lttpWarehouseStorekeeperTerm.create({
    data: {
      userId: Number(userId),
      unitId: Number(unitId),
      startDate,
      endDate: null,
    },
  });
}

function assertMayAssignStorekeeper(actor, unitId) {
  const typeName = actor?.typeName ?? actor?.type?.name ?? null;
  if (typeName === "superadmin") {
    return;
  }
  const actorUnitId = Number(actor?.unitId ?? actor?.unit?.id);
  const actorDepth = actor?.unitDepth ?? actor?.unit?.depth;
  if (
    typeName === "admin" &&
    isLevel1Depth(actorDepth) &&
    Number.isInteger(actorUnitId) &&
    actorUnitId === Number(unitId)
  ) {
    return;
  }
  throw new AppError({
    message: "Chỉ admin cấp 1 của đơn vị hoặc superadmin được gán thủ kho.",
    statusCode: 403,
    code: ERROR_CODES.FORBIDDEN,
  });
}

async function assertStorekeeperCandidate(userId, unitId, db) {
  const user = await dbOf(db).user.findFirst({
    where: {
      id: Number(userId),
      unitId: Number(unitId),
      deletedAt: null,
      isActive: true,
    },
    select: STOREKEEPER_USER_SELECT,
  });
  if (!user) {
    throw new AppError({
      message: "Thủ kho phải là user đang hoạt động thuộc đơn vị cấp 1 này.",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  return user;
}

async function assignStorekeeperTerm(
  { userId, unitId, yearMonth, actor },
  db,
) {
  const prisma = dbOf(db);
  const unit = await prisma.unit.findUnique({
    where: { id: Number(unitId) },
    select: { id: true, depth: true },
  });
  if (!unit || !isLevel1Depth(unit.depth)) {
    throw new AppError({
      message: "Chỉ đơn vị cấp 1 được gán thủ kho.",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  assertMayAssignStorekeeper(actor, unit.id);
  await assertStorekeeperCandidate(userId, unit.id, prisma);

  const requestedMonth = yearMonth || currentYearMonth();
  const hasHistory = await unitHasStorekeeperHistory(unit.id, prisma);
  const startMonth = resolveStorekeeperStartMonth({
    hasHistory,
    requestedMonth,
  });
  const conflictTerm = await findStorekeeperTermForUnitAtMonth(unit.id, startMonth, prisma);
  if (conflictTerm && Number(conflictTerm.userId) !== Number(userId)) {
    if (conflictTerm.endDate != null) {
      throw new AppError({
        message: "Mốc tháng chồng lên lịch sử thủ kho đã kết thúc. Chọn tháng sau nhiệm kỳ cũ.",
        statusCode: 400,
        code: ERROR_CODES.VALIDATION_ERROR,
      });
    }
    await closeOpenStorekeeperTerms(
      { userId: conflictTerm.userId, unitId: unit.id, fromYearMonth: requestedMonth },
      prisma,
    );
  }
  await closeOpenStorekeeperTerms({ userId, fromYearMonth: startMonth }, prisma);
  const stillOpen = await findStorekeeperTermForUnitAtMonth(unit.id, startMonth, prisma);
  if (stillOpen && Number(stillOpen.userId) === Number(userId)) {
    return { startMonth, term: stillOpen };
  }
  const term = await openStorekeeperTerm(
    { userId, unitId: unit.id, startYearMonth: startMonth },
    prisma,
  );
  return { startMonth, term };
}

async function resolveStorekeeperForUnitAtDate(unitId, asOfDate, db) {
  const level1Id = await resolveLevel1UnitId(unitId, db);
  if (!level1Id) {
    return { user: null, userId: null, name: "", signatureName: "", hasSignature: false, assigned: false };
  }
  const ym = yearMonthFromDate(asOfDate) || currentYearMonth();
  const term = await findStorekeeperTermForUnitAtMonth(level1Id, ym, db);
  if (!term?.user) {
    return { user: null, userId: null, name: "", signatureName: "", hasSignature: false, assigned: false };
  }
  return {
    user: term.user,
    userId: term.user.id,
    name: displayNameFromUser(term.user),
    signatureName: signatureNameFromUser(term.user),
    hasSignature: Boolean(term.user.profile?.signatureUrl),
    assigned: true,
    unitId: level1Id,
    startDate: term.startDate,
    endDate: term.endDate,
  };
}

async function listStorekeeperCandidates(unitId, db) {
  const rows = await dbOf(db).user.findMany({
    where: {
      unitId: Number(unitId),
      deletedAt: null,
      isActive: true,
    },
    select: STOREKEEPER_USER_SELECT,
    orderBy: { id: "asc" },
  });
  return rows.map((u) => ({
    id: u.id,
    username: u.username,
    fullName: u.profile?.fullName ?? null,
    rankAbbr: u.profile?.rankAbbr ?? null,
    typeName: u.type?.name ?? null,
    hasSignature: Boolean(u.profile?.signatureUrl),
    displayName: signatureNameFromUser(u) || displayNameFromUser(u),
  }));
}

async function listStorekeeperHistory(unitId, db) {
  const rows = await dbOf(db).lttpWarehouseStorekeeperTerm.findMany({
    where: { unitId: Number(unitId) },
    include: { user: { select: STOREKEEPER_USER_SELECT } },
    orderBy: { startDate: "asc" },
  });
  return rows.map((term) => ({
    id: term.id,
    userId: term.userId,
    unitId: term.unitId,
    startDate:
      term.startDate instanceof Date
        ? term.startDate.toISOString().slice(0, 10)
        : String(term.startDate ?? "").slice(0, 10),
    endDate:
      term.endDate == null
        ? null
        : term.endDate instanceof Date
          ? term.endDate.toISOString().slice(0, 10)
          : String(term.endDate).slice(0, 10),
    fullName: displayNameFromUser(term.user),
    hasSignature: Boolean(term.user?.profile?.signatureUrl),
  }));
}

export {
  STOREKEEPER_USER_SELECT,
  displayNameFromUser,
  signatureNameFromUser,
  resolveLevel1UnitId,
  unitHasStorekeeperHistory,
  findStorekeeperTermForUnitAtMonth,
  closeOpenStorekeeperTerms,
  openStorekeeperTerm,
  assignStorekeeperTerm,
  resolveStorekeeperForUnitAtDate,
  listStorekeeperCandidates,
  listStorekeeperHistory,
  assertMayAssignStorekeeper,
};
