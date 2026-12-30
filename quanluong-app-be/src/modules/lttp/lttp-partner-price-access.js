import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";

function isLevel1UnitDepth(depth) {
  if (typeof depth === "string") {
    return depth.trim() === "0";
  }
  return Number.isInteger(depth) && depth === 0;
}

function canViewLttpPartnerPrice(actor) {
  const typeName = actor?.type?.name;
  if (typeName === "superadmin") return true;
  return typeName === "admin" && isLevel1UnitDepth(actor?.unit?.depth);
}

function omitPartnerPriceFields(value) {
  if (Array.isArray(value)) {
    return value.map((item) => omitPartnerPriceFields(item));
  }
  if (!value || typeof value !== "object") {
    return value;
  }
  const next = {};
  for (const [key, nested] of Object.entries(value)) {
    if (key === "partnerUnitPrice") continue;
    next[key] = omitPartnerPriceFields(nested);
  }
  return next;
}

function resolvePartnerPriceWrite({ requested, previous, allowed }) {
  if (!allowed) {
    if (requested !== undefined) {
      throw new AppError({
        message: "Chỉ admin đơn vị cấp 1 được sửa giá đối tác",
        statusCode: 403,
        code: ERROR_CODES.FORBIDDEN,
      });
    }
    return previous ?? null;
  }
  if (requested === undefined) {
    return previous ?? null;
  }
  if (requested === null || requested === "") {
    return null;
  }
  return requested;
}

/** Form giá mặt hàng để trống thì giữ giá đối tác đang có, không ghi null đè bảng đối tác. */
function resolveItemManagePartnerPriceWrite({ requested, previous, allowed }) {
  if (allowed && (requested === null || requested === "") && previous != null) {
    return previous;
  }
  return resolvePartnerPriceWrite({ requested, previous, allowed });
}

export {
  canViewLttpPartnerPrice,
  isLevel1UnitDepth,
  omitPartnerPriceFields,
  resolveItemManagePartnerPriceWrite,
  resolvePartnerPriceWrite,
};
