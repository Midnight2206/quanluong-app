import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";
import { canViewLttpPartnerPrice } from "./lttp-partner-price-access.js";

function assertLttpExcelImportActor(actor) {
  if (canViewLttpPartnerPrice(actor)) return;
  throw new AppError({
    message: "Chỉ admin đơn vị cấp 1 được nhập Excel bảng giá",
    statusCode: 403,
    code: ERROR_CODES.FORBIDDEN,
  });
}

function lttpExcelImportAccessMiddleware(req, _res, next) {
  try {
    assertLttpExcelImportActor(req.user);
    next();
  } catch (err) {
    next(err);
  }
}

export { assertLttpExcelImportActor, lttpExcelImportAccessMiddleware };
