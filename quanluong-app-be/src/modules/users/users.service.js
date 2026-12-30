import bcrypt from "bcryptjs";
import { prisma } from "../../infra/database/prisma/prisma.client.js";
import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";
import {
  assertUnitIdInScope,
  entityUnitIdWhere,
  UNIT_SCOPE_MODES,
} from "../../shared/units/unit-scope.service.js";
import {
  blankUnitFieldsForSupplier,
  LTTP_SUPPLIER_TYPE_NAME,
  syncLttpSupplierAssignment,
} from "../lttp-supplier/lttp-supplier.links.js";
import {
  shouldAutoVerifyEmailOnCreate,
  softDeleteActorError,
  superadminTypeAssignError,
} from "./user-type-assign.js";
import {
  currentYearMonth,
  parseYearMonth,
} from "../../shared/users/user-unit-term.js";
import {
  ensureOriginUserUnitTerm,
  syncUserUnitIdToCurrentMonth,
  syncUsersUnitIdToCurrentMonth,
  upsertUserUnitTerm,
} from "../../shared/users/user-unit-term.service.js";
import { NVQL_TYPE_NAME } from "../../shared/users/nvql-recipient.service.js";
import {
  assignNvqlTerm,
  closeOpenNvqlTerms,
  findNvqlTermForUnitAtMonth,
  unitHasNvqlHistory,
} from "../../shared/users/nvql-term.service.js";
import { resolveNvqlStartMonth } from "../../shared/users/nvql-term.js";
import {
  assertMayAssignNvql,
  assertNvqlOnLevel2,
  nvqlConflictError,
  nvqlHistoryOverlapError,
} from "./nvql-assign.js";

const USER_INCLUDE = {
  type: true,
  unit: true,
  assignedUnit: true,
  profile: true,
  jobTitle: true,
  userUnitTerms: {
    orderBy: { effectiveDate: "asc" },
    include: { unit: { select: { id: true, name: true, depth: true } } },
  },
  nvqlTerms: {
    orderBy: { startDate: "asc" },
    include: { unit: { select: { id: true, name: true, depth: true } } },
  },
};

const ADMIN_TYPE_NAME = "admin";
const USER_TYPE_NAME = "user";

function throwIfNvqlAssignFailed(assigned) {
  if (!assigned?.conflict) {
    return;
  }
  if (assigned.historical) {
    throw nvqlHistoryOverlapError();
  }
  throw nvqlConflictError(assigned.conflict);
}

async function assertNvqlMonthAvailable({ unitId, yearMonth, excludeUserId, confirmReplace }, db) {
  const term = await findNvqlTermForUnitAtMonth(unitId, yearMonth, db);
  if (!term || Number(term.userId) === Number(excludeUserId)) {
    return;
  }
  if (term.endDate != null) {
    throw nvqlHistoryOverlapError();
  }
  if (confirmReplace !== true) {
    throw nvqlConflictError(term.user);
  }
}

function assertSuperadminMayAssignSupplier(typeName, scope) {
  if (typeName !== LTTP_SUPPLIER_TYPE_NAME) {
    return;
  }
  if (scope?.mode !== UNIT_SCOPE_MODES.ALL) {
    throw new AppError({
      message: "Chỉ superadmin được tạo tài khoản nhà cung cấp.",
      statusCode: 403,
      code: ERROR_CODES.FORBIDDEN,
    });
  }
}

function assertSuperadminMayAssignSuperadminType(typeName, scope) {
  const message = superadminTypeAssignError(typeName, scope?.mode);
  if (!message) {
    return;
  }
  throw new AppError({
    message,
    statusCode: 403,
    code: ERROR_CODES.FORBIDDEN,
  });
}

async function assertAdminOnlyOnLevel1(typeId, unitId) {
  if (unitId == null || typeId == null) {
    return;
  }
  const type = await prisma.type.findUnique({ where: { id: typeId } });
  if (!type || type.name !== ADMIN_TYPE_NAME) {
    return;
  }
  const unit = await prisma.unit.findUnique({
    where: { id: unitId },
    select: { depth: true },
  });
  if (!unit || unit.depth !== 0) {
    throw new AppError({
      message: "Chỉ đơn vị cấp 1 được gán tài khoản admin",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
}

/** Đơn vị có ít nhất một tài khoản admin đang hoạt động (nghiệp vụ địa phương). */
async function unitHasAdminUser(unitId) {
  if (unitId == null) {
    return false;
  }
  const adminType = await prisma.type.findFirst({
    where: { name: ADMIN_TYPE_NAME },
    select: { id: true },
  });
  if (!adminType) {
    return false;
  }
  const n = await prisma.user.count({
    where: {
      unitId,
      typeId: adminType.id,
      isActive: true,
      deletedAt: null,
    },
  });
  return n > 0;
}

/**
 * Chức danh gắn đơn vị `jobTitleUnitId` có áp dụng cho user ở `userUnitId` không
 * (cùng đơn vị hoặc chức danh thuộc đơn vị tổ tiên khi đi từ user lên gốc).
 */
async function isJobTitleUnitOnUserBranch(jobTitleUnitId, userUnitId) {
  if (jobTitleUnitId == null || userUnitId == null) {
    return false;
  }
  const seen = new Set();
  let cur = userUnitId;
  while (cur != null && !seen.has(cur)) {
    seen.add(cur);
    if (cur === jobTitleUnitId) {
      return true;
    }
    const u = await prisma.unit.findUnique({
      where: { id: cur },
      select: { parentId: true },
    });
    cur = u?.parentId ?? null;
  }
  return false;
}

/**
 * - Cùng đơn vị: luôn được.
 * - Khác đơn vị: chỉ khi đơn vị user chưa có admin địa phương và chức danh thuộc đơn vị cấp trên trên nhánh.
 */
async function assertJobTitleAssignableToUser(jobTitleId, userUnitId) {
  if (!jobTitleId || !userUnitId) {
    return;
  }
  const jt = await prisma.jobTitle.findUnique({
    where: { id: jobTitleId },
    select: { unitId: true },
  });
  if (!jt) {
    return;
  }
  if (jt.unitId === userUnitId) {
    return;
  }
  const hasLocalAdmin = await unitHasAdminUser(userUnitId);
  if (hasLocalAdmin) {
    throw new AppError({
      message:
        "Chức danh phải thuộc đúng đơn vị của người dùng — đơn vị này đã có tài khoản admin.",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  const ok = await isJobTitleUnitOnUserBranch(jt.unitId, userUnitId);
  if (!ok) {
    throw new AppError({
      message:
        "Chức danh không thuộc đơn vị của người dùng hoặc đơn vị cấp trên trên cùng nhánh — khi đơn vị chưa có admin, chỉ dùng chức danh do cấp trên khai báo.",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
}

async function ensureRelationsExist({ typeId, unitId, assignedUnitId, jobTitleId }, scope) {
  const [type, unit, assignedUnit, jobTitle] = await Promise.all([
    typeId ? prisma.type.findUnique({ where: { id: typeId } }) : null,
    unitId ? prisma.unit.findUnique({ where: { id: unitId } }) : null,
    assignedUnitId ? prisma.assignedUnit.findUnique({ where: { id: assignedUnitId } }) : null,
    jobTitleId ? prisma.jobTitle.findUnique({ where: { id: jobTitleId } }) : null,
  ]);

  if (typeId && !type) {
    throw new AppError({
      message: "Referenced type was not found",
      statusCode: 404,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  if (unitId && !unit) {
    throw new AppError({
      message: "Referenced unit was not found",
      statusCode: 404,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  if (assignedUnitId && !assignedUnit) {
    throw new AppError({
      message: "Referenced assigned unit was not found",
      statusCode: 404,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  if (jobTitleId && !jobTitle) {
    throw new AppError({
      message: "Referenced job title was not found",
      statusCode: 404,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  if (assignedUnit && unitId && assignedUnit.unitId !== unitId) {
    throw new AppError({
      message: "Assigned unit does not belong to the selected unit",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }

  if (scope?.mode && scope.mode !== UNIT_SCOPE_MODES.ALL) {
    if (unitId && unit) {
      assertUnitIdInScope(unit.id, scope);
    }
    if (assignedUnitId && assignedUnit) {
      assertUnitIdInScope(assignedUnit.unitId, scope);
    }
    if (jobTitleId && jobTitle) {
      assertUnitIdInScope(jobTitle.unitId, scope);
    }
  }

  if (jobTitleId && jobTitle && unitId && unit) {
    await assertJobTitleAssignableToUser(jobTitleId, unit.id);
  }

  return {
    type,
    unit,
    assignedUnit,
    jobTitle,
  };
}

async function ensureUniqueUserFields({ username, email, excludeUserId }) {
  const orConditions = [
    ...(username ? [{ username }] : []),
    ...(email ? [{ email }] : []),
  ];

  if (!orConditions.length) {
    return;
  }

  const existingUser = await prisma.user.findFirst({
    where: {
      deletedAt: null,
      OR: orConditions,
      ...(excludeUserId
        ? {
            NOT: {
              id: excludeUserId,
            },
          }
        : {}),
    },
  });

  if (existingUser) {
    throw new AppError({
      message: "Username or email already exists",
      statusCode: 409,
      code: ERROR_CODES.CONFLICT,
    });
  }
}

async function listUsers(scope, effectiveUnitIds) {
  const ids = await prisma.user.findMany({
    where: {
      deletedAt: null,
      ...entityUnitIdWhere(scope, effectiveUnitIds),
    },
    select: { id: true },
  });
  await syncUsersUnitIdToCurrentMonth(ids.map((user) => user.id));
  return prisma.user.findMany({
    where: {
      deletedAt: null,
      ...entityUnitIdWhere(scope, effectiveUnitIds),
    },
    include: USER_INCLUDE,
    orderBy: {
      createdAt: "desc",
    },
  });
}

async function getUserById(userId, scope, effectiveUnitIds) {
  await syncUserUnitIdToCurrentMonth(userId);
  const user = await prisma.user.findFirst({
    where: {
      id: userId,
      deletedAt: null,
      ...entityUnitIdWhere(scope, effectiveUnitIds),
    },
    include: USER_INCLUDE,
  });

  if (!user) {
    throw new AppError({
      message: "User was not found",
      statusCode: 404,
      code: ERROR_CODES.NOT_FOUND,
    });
  }

  return user;
}

async function createUser(payload, scope, effectiveUnitIds, actor = {}) {
  const relations = await ensureRelationsExist(
    {
      typeId: payload.typeId,
      unitId: payload.unitId,
      assignedUnitId: payload.assignedUnitId,
      jobTitleId: payload.jobTitleId,
    },
    scope,
  );
  assertSuperadminMayAssignSupplier(relations.type?.name, scope);
  assertSuperadminMayAssignSuperadminType(relations.type?.name, scope);
  assertMayAssignNvql(relations.type?.name, actor, scope);
  await ensureUniqueUserFields({
    username: payload.username,
    email: payload.email,
  });

  const cleared = blankUnitFieldsForSupplier(relations.type?.name, {
    unitId: payload.unitId || null,
    assignedUnitId: payload.assignedUnitId || null,
    jobTitleId: payload.jobTitleId || null,
  });

  const effectiveUnitId =
    cleared.unitId ||
    (cleared.assignedUnitId ? relations.assignedUnit?.unitId : null) ||
    null;
  if (scope?.mode !== UNIT_SCOPE_MODES.ALL) {
    if (effectiveUnitId == null) {
      throw new AppError({
        message: "unitId or assignedUnitId is required",
        statusCode: 400,
        code: ERROR_CODES.VALIDATION_ERROR,
      });
    }
    assertUnitIdInScope(effectiveUnitId, scope);
  }

  if (
    effectiveUnitIds != null &&
    effectiveUnitIds.length > 0 &&
    effectiveUnitId != null &&
    !effectiveUnitIds.includes(effectiveUnitId)
  ) {
    throw new AppError({
      message: "Đơn vị gán user ngoài nhánh đang chọn (kiểm tra X-Target-Unit-Id).",
      statusCode: 403,
      code: ERROR_CODES.FORBIDDEN,
    });
  }

  const hashedPassword = await bcrypt.hash(payload.password, 10);

  const resolvedUnitId =
    cleared.unitId ||
    (cleared.assignedUnitId ? relations.assignedUnit?.unitId : null) ||
    null;
  await assertAdminOnlyOnLevel1(payload.typeId, resolvedUnitId);
  if (cleared.jobTitleId && resolvedUnitId) {
    await assertJobTitleAssignableToUser(cleared.jobTitleId, resolvedUnitId);
  }
  if (relations.type?.name === NVQL_TYPE_NAME) {
    const unit = resolvedUnitId
      ? await prisma.unit.findUnique({ where: { id: resolvedUnitId }, select: { id: true, depth: true } })
      : null;
    await assertNvqlOnLevel2(NVQL_TYPE_NAME, unit);
    const hasHistory = await unitHasNvqlHistory(resolvedUnitId);
    const startMonth = resolveNvqlStartMonth({
      hasHistory,
      requestedMonth: currentYearMonth(),
      isTransfer: false,
    });
    await assertNvqlMonthAvailable({
      unitId: resolvedUnitId,
      yearMonth: startMonth,
      excludeUserId: null,
      confirmReplace: false,
    });
    await assertNvqlMonthAvailable({
      unitId: resolvedUnitId,
      yearMonth: currentYearMonth(),
      excludeUserId: null,
      confirmReplace: false,
    });
  }

  const created = await prisma.$transaction(async (tx) => {
    if (relations.type?.name === NVQL_TYPE_NAME) {
      const hasHistory = await unitHasNvqlHistory(resolvedUnitId, tx);
      const startMonth = resolveNvqlStartMonth({
        hasHistory,
        requestedMonth: currentYearMonth(),
        isTransfer: false,
      });
      await assertNvqlMonthAvailable({
        unitId: resolvedUnitId,
        yearMonth: startMonth,
        excludeUserId: null,
        confirmReplace: false,
      }, tx);
    }
    const createdUser = await tx.user.create({
      data: {
        username: payload.username,
        email: payload.email,
        password: hashedPassword,
        typeId: payload.typeId,
        unitId: resolvedUnitId,
        assignedUnitId: cleared.assignedUnitId,
        jobTitleId: cleared.jobTitleId,
        registrationStatus: "APPROVED",
        emailVerifiedAt: shouldAutoVerifyEmailOnCreate({
          actorTypeName: actor?.typeName ?? null,
          createdTypeName: relations.type?.name ?? null,
        })
          ? new Date()
          : null,
        profile: {
          create: payload.profile,
        },
      },
      include: USER_INCLUDE,
    });
    await syncLttpSupplierAssignment(
      createdUser.id,
      {
        nextTypeName: relations.type?.name,
        mode: "create",
        supplierIds: payload.supplierIds,
      },
      tx,
    );
    if (createdUser.unitId) {
      await ensureOriginUserUnitTerm(createdUser, tx);
    }
    if (relations.type?.name === NVQL_TYPE_NAME && resolvedUnitId) {
      const assigned = await assignNvqlTerm(
        {
          userId: createdUser.id,
          unitId: resolvedUnitId,
          yearMonth: currentYearMonth(),
          isTransfer: false,
          confirmReplace: false,
        },
        tx,
      );
      throwIfNvqlAssignFailed(assigned);
    }
    return createdUser;
  });
  return prisma.user.findUnique({ where: { id: created.id }, include: USER_INCLUDE });
}

async function patchUser(userId, payload, scope, options = {}) {
  const { actorId = null, effectiveUnitIds } = options;
  const existingUser = await getUserById(userId, scope, effectiveUnitIds);

  if (
    actorId != null &&
    userId === actorId &&
    Object.hasOwn(payload, "jobTitleId")
  ) {
    throw new AppError({
      message: "Không thể tự gán hoặc tự đổi chức danh cho chính mình.",
      statusCode: 403,
      code: ERROR_CODES.FORBIDDEN,
    });
  }

  if (payload.username || payload.email) {
    await ensureUniqueUserFields({
      username: payload.username,
      email: payload.email,
      excludeUserId: userId,
    });
  }

  if (payload.typeId || payload.unitId || payload.assignedUnitId || payload.jobTitleId) {
    await ensureRelationsExist(
      {
        typeId: payload.typeId,
        unitId: payload.unitId,
        assignedUnitId: payload.assignedUnitId,
        jobTitleId: payload.jobTitleId,
      },
      scope,
    );
    if (!payload.unitId && payload.assignedUnitId) {
      const au = await prisma.assignedUnit.findUnique({
        where: { id: payload.assignedUnitId },
      });
      if (au?.unitId) {
        payload.unitId = au.unitId;
      }
    }
  }

  const nextTypeId = payload.typeId ?? existingUser?.typeId;
  const nextType = nextTypeId
    ? await prisma.type.findUnique({
        where: { id: nextTypeId },
        select: { name: true },
      })
    : null;
  const nextTypeName = nextType?.name ?? null;
  assertSuperadminMayAssignSupplier(nextTypeName, scope);
  assertSuperadminMayAssignSuperadminType(nextTypeName, scope);
  assertMayAssignNvql(nextTypeName, {
    typeName: options.actorTypeName,
    unitDepth: options.actorUnitDepth,
  }, scope);

  if (
    nextTypeName !== LTTP_SUPPLIER_TYPE_NAME &&
    Object.hasOwn(payload, "unitId")
  ) {
    assertUnitIdInScope(payload.unitId ?? null, scope, {
      allowNull: scope?.mode === UNIT_SCOPE_MODES.ALL,
    });
  }

  if (
    nextTypeName !== LTTP_SUPPLIER_TYPE_NAME &&
    effectiveUnitIds != null &&
    effectiveUnitIds.length > 0 &&
    Object.hasOwn(payload, "unitId") &&
    payload.unitId != null &&
    !effectiveUnitIds.includes(payload.unitId)
  ) {
    throw new AppError({
      message: "Đơn vị đích ngoài nhánh đang chọn.",
      statusCode: 403,
      code: ERROR_CODES.FORBIDDEN,
    });
  }

  if (
    nextTypeName !== LTTP_SUPPLIER_TYPE_NAME &&
    Object.hasOwn(payload, "jobTitleId") &&
    payload.jobTitleId
  ) {
    if (existingUser?.unitId) {
      await assertJobTitleAssignableToUser(payload.jobTitleId, existingUser.unitId);
    }
  }

  const nextUnitId = Object.hasOwn(payload, "unitId")
    ? nextTypeName === LTTP_SUPPLIER_TYPE_NAME
      ? null
      : payload.unitId
    : existingUser?.unitId;
  await assertAdminOnlyOnLevel1(nextTypeId, nextUnitId);

  const unitChanging =
    Object.hasOwn(payload, "unitId") &&
    Number(payload.unitId || 0) !== Number(existingUser?.unitId || 0);
  const wasNvql = existingUser?.type?.name === NVQL_TYPE_NAME;
  const willBeNvql = nextTypeName === NVQL_TYPE_NAME;
  const nvqlRoleChanging = wasNvql !== willBeNvql;
  const nvqlTransferring = wasNvql && willBeNvql && unitChanging;
  const transferMonth = parseYearMonth(payload.unitEffectiveMonth);
  if (unitChanging || nvqlRoleChanging) {
    if (!transferMonth) {
      throw new AppError({
        message: "Cần mốc tháng YYYY-MM (hiệu lực từ ngày 01).",
        statusCode: 400,
        code: ERROR_CODES.VALIDATION_ERROR,
      });
    }
  }
  if (unitChanging) {
    const dest = nextUnitId
      ? await prisma.unit.findUnique({ where: { id: nextUnitId }, select: { id: true, depth: true } })
      : null;
    if (!dest || Number(dest.depth) !== 1) {
      throw new AppError({
        message: "Chỉ chuyển sang đơn vị cấp 2.",
        statusCode: 400,
        code: ERROR_CODES.VALIDATION_ERROR,
      });
    }
  }

  const nvqlMonth = transferMonth || currentYearMonth();
  const nvqlUnitId = unitChanging ? nextUnitId : existingUser?.unitId;
  if (willBeNvql) {
    const unit = nvqlUnitId
      ? await prisma.unit.findUnique({ where: { id: nvqlUnitId }, select: { id: true, depth: true } })
      : null;
    await assertNvqlOnLevel2(NVQL_TYPE_NAME, unit);
    if (nvqlRoleChanging || nvqlTransferring) {
      const hasHistory = await unitHasNvqlHistory(nvqlUnitId);
      const startMonth = resolveNvqlStartMonth({
        hasHistory,
        requestedMonth: nvqlMonth,
        isTransfer: nvqlTransferring,
      });
      await assertNvqlMonthAvailable({
        unitId: nvqlUnitId,
        yearMonth: startMonth,
        excludeUserId: userId,
        confirmReplace: payload.confirmReplaceNvql === true,
      });
    }
  }

  const applyUnitNow = !unitChanging || (transferMonth && transferMonth <= currentYearMonth());

  const data = blankUnitFieldsForSupplier(nextTypeName, {
    ...(payload.username ? { username: payload.username } : {}),
    ...(payload.email ? { email: payload.email } : {}),
    ...(payload.typeId ? { typeId: payload.typeId } : {}),
    ...(Object.hasOwn(payload, "unitId") && applyUnitNow ? { unitId: payload.unitId || null } : {}),
    ...(Object.hasOwn(payload, "assignedUnitId")
      ? { assignedUnitId: payload.assignedUnitId || null }
      : {}),
    ...(Object.hasOwn(payload, "jobTitleId") ? { jobTitleId: payload.jobTitleId || null } : {}),
    ...(Object.hasOwn(payload, "isActive") ? { isActive: payload.isActive } : {}),
    ...(payload.password ? { password: await bcrypt.hash(payload.password, 10) } : {}),
    ...(payload.profile
      ? {
          profile: {
            upsert: {
              update: payload.profile,
              create: {
                fullName: payload.profile.fullName || payload.username || "New user",
                ...payload.profile,
              },
            },
          },
        }
      : {}),
  });

  const updated = await prisma.$transaction(async (tx) => {
    if (wasNvql && !willBeNvql) {
      await closeOpenNvqlTerms({ userId, fromYearMonth: nvqlMonth }, tx);
    }
    if (willBeNvql && (nvqlRoleChanging || nvqlTransferring)) {
      const userType = await tx.type.findUnique({ where: { name: USER_TYPE_NAME }, select: { id: true } });
      if (!userType) {
        throw new AppError({
          message: "Thiếu loại tài khoản user.",
          statusCode: 500,
          code: ERROR_CODES.INTERNAL_SERVER_ERROR,
        });
      }
      const assigned = await assignNvqlTerm(
        {
          userId,
          unitId: nvqlUnitId,
          yearMonth: nvqlMonth,
          isTransfer: nvqlTransferring,
          confirmReplace: payload.confirmReplaceNvql === true,
          userTypeId: userType.id,
        },
        tx,
      );
      throwIfNvqlAssignFailed(assigned);
    }
    if (unitChanging && nextUnitId) {
      await ensureOriginUserUnitTerm(existingUser, tx);
      await upsertUserUnitTerm(
        { userId, unitId: nextUnitId, yearMonth: transferMonth },
        tx,
      );
    }
    const updatedUser = await tx.user.update({
      where: {
        id: userId,
      },
      data,
      include: USER_INCLUDE,
    });
    await syncLttpSupplierAssignment(
      updatedUser.id,
      {
        nextTypeName,
        mode: "patch",
        supplierIds: Object.hasOwn(payload, "supplierIds")
          ? payload.supplierIds
          : undefined,
      },
      tx,
    );
    return updatedUser;
  });
  await syncUserUnitIdToCurrentMonth(userId);
  return prisma.user.findUnique({ where: { id: userId }, include: USER_INCLUDE });
}

async function replaceUser(userId, payload, scope, effectiveUnitIds) {
  const existingUser = await getUserById(userId, scope, effectiveUnitIds);
  const relations = await ensureRelationsExist(
    {
      typeId: payload.typeId,
      unitId: payload.unitId,
      assignedUnitId: payload.assignedUnitId,
      jobTitleId: payload.jobTitleId,
    },
    scope,
  );
  assertSuperadminMayAssignSupplier(relations.type?.name, scope);
  assertSuperadminMayAssignSuperadminType(relations.type?.name, scope);
  await ensureUniqueUserFields({
    username: payload.username,
    email: payload.email,
    excludeUserId: userId,
  });

  const cleared = blankUnitFieldsForSupplier(relations.type?.name, {
    unitId: payload.unitId || null,
    assignedUnitId: payload.assignedUnitId || null,
    jobTitleId: payload.jobTitleId || null,
  });

  const effectiveUnitId =
    cleared.unitId ||
    (cleared.assignedUnitId ? relations.assignedUnit?.unitId : null) ||
    null;
  if (scope?.mode !== UNIT_SCOPE_MODES.ALL) {
    if (effectiveUnitId == null) {
      throw new AppError({
        message: "unitId or assignedUnitId is required",
        statusCode: 400,
        code: ERROR_CODES.VALIDATION_ERROR,
      });
    }
    assertUnitIdInScope(effectiveUnitId, scope);
  }

  if (cleared.jobTitleId && effectiveUnitId) {
    await assertJobTitleAssignableToUser(cleared.jobTitleId, effectiveUnitId);
  }

  await assertAdminOnlyOnLevel1(payload.typeId, effectiveUnitId);

  const wasNvql = existingUser?.type?.name === NVQL_TYPE_NAME;
  const willBeNvql = relations.type?.name === NVQL_TYPE_NAME;
  const unitChanging = Number(existingUser?.unitId || 0) !== Number(effectiveUnitId || 0);
  if (willBeNvql) {
    const unit = effectiveUnitId
      ? await prisma.unit.findUnique({ where: { id: effectiveUnitId }, select: { id: true, depth: true } })
      : null;
    await assertNvqlOnLevel2(NVQL_TYPE_NAME, unit);
    const hasHistory = await unitHasNvqlHistory(effectiveUnitId);
    const startMonth = resolveNvqlStartMonth({
      hasHistory,
      requestedMonth: currentYearMonth(),
      isTransfer: wasNvql && unitChanging,
    });
    await assertNvqlMonthAvailable({
      unitId: effectiveUnitId,
      yearMonth: startMonth,
      excludeUserId: userId,
      confirmReplace: false,
    });
  }

  const hashedPassword = await bcrypt.hash(payload.password, 10);

  const updated = await prisma.$transaction(async (tx) => {
    if (wasNvql && !willBeNvql) {
      await closeOpenNvqlTerms({ userId, fromYearMonth: currentYearMonth() }, tx);
    }
    if (willBeNvql && (!wasNvql || unitChanging)) {
      const assigned = await assignNvqlTerm(
        {
          userId,
          unitId: effectiveUnitId,
          yearMonth: currentYearMonth(),
          isTransfer: wasNvql && unitChanging,
          confirmReplace: false,
        },
        tx,
      );
      throwIfNvqlAssignFailed(assigned);
    }
    if (unitChanging && effectiveUnitId) {
      await ensureOriginUserUnitTerm(existingUser, tx);
      await upsertUserUnitTerm(
        { userId, unitId: effectiveUnitId, yearMonth: currentYearMonth() },
        tx,
      );
    }
    const updatedUser = await tx.user.update({
      where: {
        id: userId,
      },
      data: {
        username: payload.username,
        email: payload.email,
        password: hashedPassword,
        typeId: payload.typeId,
        unitId: effectiveUnitId,
        assignedUnitId: cleared.assignedUnitId,
        jobTitleId: cleared.jobTitleId,
        profile: {
          upsert: {
            update: payload.profile,
            create: payload.profile,
          },
        },
      },
      include: USER_INCLUDE,
    });
    await syncLttpSupplierAssignment(
      updatedUser.id,
      {
        nextTypeName: relations.type?.name,
        mode: "replace",
        supplierIds: payload.supplierIds,
      },
      tx,
    );
    return updatedUser;
  });
  return updated;
}

async function softDeleteUser(userId, scope, effectiveUnitIds, actorId) {
  const existing = await getUserById(userId, scope, effectiveUnitIds);
  const blocked = softDeleteActorError({
    actorId,
    targetId: existing.id,
    targetTypeName: existing.type?.name,
    scopeMode: scope?.mode,
  });
  if (blocked) {
    throw new AppError({
      message: blocked,
      statusCode: 403,
      code: ERROR_CODES.FORBIDDEN,
    });
  }

  return prisma.user.update({
    where: {
      id: userId,
    },
    data: {
      deletedAt: new Date(),
      isActive: false,
      refreshTokens: {
        updateMany: {
          where: {
            revokedAt: null,
          },
          data: {
            revokedAt: new Date(),
          },
        },
      },
    },
    include: USER_INCLUDE,
  });
}

export { createUser, getUserById, listUsers, patchUser, replaceUser, softDeleteUser };
