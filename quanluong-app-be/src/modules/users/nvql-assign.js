import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";
import { findNvqlForUnitAtMonth, displayName } from "../../shared/users/nvql-recipient.service.js";
import { NVQL_TYPE_NAME } from "../../shared/users/nvql-recipient.service.js";
import { isLevel1UnitDepth } from "../lttp/lttp-partner-price-access.js";

const ADMIN_TYPE_NAME = "admin";
const SUPERADMIN_TYPE_NAME = "superadmin";

function assertMayAssignNvql(typeName, actor, scope) {
  if (typeName !== NVQL_TYPE_NAME) {
    return;
  }
  if (scope?.mode === "all" || actor?.typeName === SUPERADMIN_TYPE_NAME) {
    return;
  }
  if (actor?.typeName === ADMIN_TYPE_NAME && isLevel1UnitDepth(actor?.unitDepth)) {
    return;
  }
  throw new AppError({
    message: "Chỉ admin đơn vị cấp 1 hoặc superadmin được gán NVQL.",
    statusCode: 403,
    code: ERROR_CODES.FORBIDDEN,
  });
}

async function assertNvqlOnLevel2(typeName, unit) {
  if (typeName !== NVQL_TYPE_NAME) {
    return;
  }
  if (!unit || Number(unit.depth) !== 1) {
    throw new AppError({
      message: "NVQL chỉ gán cho đơn vị cấp 2.",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
}

async function findConflictingNvql({ unitId, yearMonth, excludeUserId }, db) {
  const existing = await findNvqlForUnitAtMonth(unitId, yearMonth, db);
  if (!existing || Number(existing.id) === Number(excludeUserId)) {
    return null;
  }
  return existing;
}

function nvqlConflictError(existing) {
  return new AppError({
    message: `Đơn vị đã có NVQL ${displayName(existing)} (#${existing.id}). Xác nhận để hạ NVQL cũ về loại user.`,
    statusCode: 409,
    code: ERROR_CODES.CONFLICT,
    details: {
      existingNvqlId: existing.id,
      existingNvqlName: displayName(existing),
    },
  });
}

function nvqlHistoryOverlapError() {
  return new AppError({
    message: "Mốc tháng chồng lên lịch sử NVQL đã kết thúc. Chọn tháng sau nhiệm kỳ cũ.",
    statusCode: 400,
    code: ERROR_CODES.VALIDATION_ERROR,
  });
}

async function demoteNvqlToUser(userId, userTypeId, db) {
  await db.user.update({
    where: { id: Number(userId) },
    data: { typeId: Number(userTypeId) },
  });
}

export {
  assertMayAssignNvql,
  assertNvqlOnLevel2,
  findConflictingNvql,
  nvqlConflictError,
  nvqlHistoryOverlapError,
  demoteNvqlToUser,
};
