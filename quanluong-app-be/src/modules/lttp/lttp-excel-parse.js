import ExcelJS from "exceljs";
import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";
import {
  neutralizeExcelFormula,
  parseExcelNumber,
  sanitizeExcelText,
} from "./lttp-excel-sanitize.js";

const LTTP_EXCEL_MAX_DATA_ROWS = 3000;
const CODE_MAX = 64;
const NAME_MAX = 255;
const UNIT_MAX = 64;

function normalizeHeaderCell(v) {
  if (v == null) return "";
  return String(v)
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0111/g, "d")
    .replace(/\u0110/g, "d")
    .replace(/\s+/g, " ");
}

function pickColumnIndex(headerRow, aliases) {
  for (let i = 0; i < headerRow.length; i += 1) {
    const h = normalizeHeaderCell(headerRow[i]);
    if (!h) continue;
    for (const a of aliases) {
      if (h === a || h.startsWith(`${a} `) || h.endsWith(` ${a}`) || h.includes(` ${a} `)) {
        return i;
      }
    }
  }
  return -1;
}

function cellRawValue(cell) {
  const v = cell?.value;
  if (v == null) return "";
  if (typeof v === "object") {
    if (v.result != null) return v.result;
    if (typeof v.text === "string") return v.text;
    if (Array.isArray(v.richText)) return v.richText.map((part) => part.text || "").join("");
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return v;
}

function textField(value, maxLength) {
  return neutralizeExcelFormula(sanitizeExcelText(value, { maxLength }));
}

async function parseLttpPriceExcelBuffer(buffer) {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new AppError({
      message: "Không đọc được file .xlsx.",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new AppError({
      message: "File Excel không có dữ liệu",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  const headerRow = [];
  sheet.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
    headerRow[col - 1] = cellRawValue(cell);
  });
  const ix = {
    code: pickColumnIndex(headerRow, ["ma", "ma hang", "ma so", "sku"]),
    name: pickColumnIndex(headerRow, ["ten", "ten hang", "ten mat hang", "ten vat tu"]),
    measure: pickColumnIndex(headerRow, ["dvt", "don vi tinh", "donvitinh"]),
    unitPrice: pickColumnIndex(headerRow, ["don gia", "dongia", "gia ban", "gia thi truong"]),
    tgsx: pickColumnIndex(headerRow, ["tgsx", "gia tgsx", "gia thanh sx"]),
    partner: pickColumnIndex(headerRow, ["gia doi tac", "doi tac", "gia dt"]),
    groupName: pickColumnIndex(headerRow, ["ten nhom", "ten nhom lttp", "ten phan loai"]),
    groupCode: pickColumnIndex(headerRow, ["ma nhom", "manhom", "nhom ma"]),
    conversion: pickColumnIndex(headerRow, ["ty le", "ti le", "he so", "quy doi", "heso quydoi"]),
  };
  if (ix.code < 0 || ix.unitPrice < 0) {
    throw new AppError({
      message: "Cần cột mã hàng và đơn giá (dòng 1 là tiêu đề, ví dụ: «Mã», «Đơn giá»).",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  const items = [];
  const lastRow = sheet.rowCount || 1;
  for (let r = 2; r <= lastRow; r += 1) {
    const row = sheet.getRow(r);
    const values = [];
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      values[col - 1] = cellRawValue(cell);
    });
    const nonempty = values.some((v) => String(v ?? "").trim() !== "");
    if (!nonempty) continue;
    if (items.length >= LTTP_EXCEL_MAX_DATA_ROWS) {
      throw new AppError({
        message: `File vượt quá ${LTTP_EXCEL_MAX_DATA_ROWS} dòng dữ liệu.`,
        statusCode: 400,
        code: ERROR_CODES.VALIDATION_ERROR,
      });
    }
    const unitPrice = ix.unitPrice >= 0 ? parseExcelNumber(values[ix.unitPrice], { rejectNegative: true }) : null;
    const tgsxPrice = ix.tgsx >= 0 ? parseExcelNumber(values[ix.tgsx], { rejectNegative: true }) : null;
    const partnerUnitPrice =
      ix.partner >= 0 ? parseExcelNumber(values[ix.partner], { rejectNegative: true }) : null;
    const conversionRate =
      ix.conversion >= 0 ? parseExcelNumber(values[ix.conversion], { rejectNegative: true }) : null;
    items.push({
      rowNumber: r,
      code: textField(values[ix.code], CODE_MAX),
      name: ix.name >= 0 ? textField(values[ix.name], NAME_MAX) : "",
      measureUnit: ix.measure >= 0 ? textField(values[ix.measure], UNIT_MAX) : "",
      groupName: ix.groupName >= 0 ? textField(values[ix.groupName], 255) : "",
      groupCode: ix.groupCode >= 0 ? textField(values[ix.groupCode], 64) : "",
      conversionRate,
      unitPrice,
      tgsxPrice,
      partnerUnitPrice,
    });
  }
  if (!items.length) {
    throw new AppError({
      message: "Không đọc được dòng dữ liệu hợp lệ",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  return { items, hasPartnerColumn: ix.partner >= 0 };
}

export { LTTP_EXCEL_MAX_DATA_ROWS, parseLttpPriceExcelBuffer };
