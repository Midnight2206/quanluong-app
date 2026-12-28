import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";

function canViewLttpPartnerPrice(actor) {
  const typeName = actor?.type?.name;
  if (typeName === "superadmin") return true;
  return typeName === "admin" && Number(actor?.unit?.depth) === 0;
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

export { canViewLttpPartnerPrice, omitPartnerPriceFields, resolvePartnerPriceWrite };
