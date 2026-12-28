import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";

const LTTP_EXCEL_MAX_BYTES = 8 * 1024 * 1024;
const LTTP_EXCEL_MAX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024;
const LTTP_EXCEL_MAX_COMPRESSION_RATIO = 80;
const LTTP_EXCEL_MAX_ZIP_ENTRIES = 256;

const XLSX_MIME = new Set([
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/zip",
  "application/octet-stream",
  "",
]);

function reject(message, statusCode = 400) {
  throw new AppError({
    message,
    statusCode,
    code: ERROR_CODES.VALIDATION_ERROR,
  });
}

function fileExtension(name) {
  const base = String(name || "").trim().toLowerCase();
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(dot) : "";
}

function startsWithBytes(buffer, bytes) {
  if (!buffer || buffer.length < bytes.length) return false;
  return bytes.every((b, i) => buffer[i] === b);
}

function looksLikeHtml(buffer) {
  const head = buffer.subarray(0, 256).toString("utf8").trim().toLowerCase();
  return head.startsWith("<!doctype html") || head.startsWith("<html") || head.startsWith("<table");
}

function looksLikeCsv(buffer) {
  const head = buffer.subarray(0, 256).toString("utf8");
  if (head.includes("\u0000")) return false;
  return /[,;\t]/.test(head) && !startsWithBytes(buffer, [0x50, 0x4b]);
}

function readUInt16(buffer, offset) {
  return buffer.readUInt16LE(offset);
}

function readUInt32(buffer, offset) {
  return buffer.readUInt32LE(offset);
}

function findEndOfCentralDirectory(buffer) {
  const min = Math.max(0, buffer.length - 22 - 65535);
  for (let i = buffer.length - 22; i >= min; i -= 1) {
    if (readUInt32(buffer, i) === 0x06054b50) return i;
  }
  return -1;
}

function inspectXlsxZip(buffer) {
  const eocd = findEndOfCentralDirectory(buffer);
  if (eocd < 0) {
    reject("File .xlsx không hợp lệ.");
  }
  const entryCount = readUInt16(buffer, eocd + 10);
  const centralSize = readUInt32(buffer, eocd + 12);
  const centralOffset = readUInt32(buffer, eocd + 16);
  if (entryCount > LTTP_EXCEL_MAX_ZIP_ENTRIES) {
    reject("File Excel có quá nhiều thành phần nén.");
  }
  if (centralOffset + centralSize > buffer.length) {
    reject("File .xlsx không hợp lệ.");
  }
  let offset = centralOffset;
  let uncompressedTotal = 0;
  let compressedTotal = 0;
  for (let i = 0; i < entryCount; i += 1) {
    if (offset + 46 > buffer.length || readUInt32(buffer, offset) !== 0x02014b50) {
      reject("File .xlsx không hợp lệ.");
    }
    const compressed = readUInt32(buffer, offset + 20);
    const uncompressed = readUInt32(buffer, offset + 24);
    const nameLen = readUInt16(buffer, offset + 28);
    const extraLen = readUInt16(buffer, offset + 30);
    const commentLen = readUInt16(buffer, offset + 32);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLen).toString("utf8");
    if (/vbaProject\.bin$/i.test(name) || /(^|\/)xl\/vbaProject\.bin$/i.test(name)) {
      reject("Không chấp nhận file Excel có macro (.xlsm). Lưu lại thành .xlsx.");
    }
    uncompressedTotal += uncompressed;
    compressedTotal += compressed;
    offset += 46 + nameLen + extraLen + commentLen;
  }
  if (uncompressedTotal > LTTP_EXCEL_MAX_UNCOMPRESSED_BYTES) {
    reject("File Excel giải nén vượt dung lượng cho phép.");
  }
  const ratioBase = Math.max(compressedTotal, 1);
  if (uncompressedTotal / ratioBase > LTTP_EXCEL_MAX_COMPRESSION_RATIO && uncompressedTotal > 64 * 1024) {
    reject("File Excel có tỷ lệ nén bất thường.");
  }
}

async function assertSafeLttpExcelUpload(file) {
  if (!file?.buffer?.length) {
    reject("Thiếu file Excel");
  }
  const buffer = file.buffer;
  const size = Number(file.size ?? buffer.length);
  if (size > LTTP_EXCEL_MAX_BYTES || buffer.length > LTTP_EXCEL_MAX_BYTES) {
    reject("File Excel tối đa 8MB.", 413);
  }
  const ext = fileExtension(file.originalname);
  const mime = String(file.mimetype || "").toLowerCase();
  if (ext === ".xls" || startsWithBytes(buffer, [0xd0, 0xcf, 0x11, 0xe0])) {
    reject("File .xls không được hỗ trợ. Mở bằng Excel và lưu thành .xlsx.");
  }
  if (ext === ".xlsm" || mime.includes("macroenabled")) {
    reject("Không chấp nhận file Excel có macro (.xlsm). Lưu lại thành .xlsx.");
  }
  if (ext === ".csv" || mime === "text/csv" || mime === "application/csv") {
    reject("Không chấp nhận file CSV. Dùng file .xlsx.");
  }
  if (ext === ".html" || ext === ".htm" || mime === "text/html" || looksLikeHtml(buffer)) {
    reject("Không chấp nhận file HTML. Dùng file .xlsx.");
  }
  if (ext !== ".xlsx") {
    reject("Chỉ nhận file .xlsx. Mở bằng Excel và lưu thành .xlsx.");
  }
  if (mime && !XLSX_MIME.has(mime) && mime !== "application/vnd.ms-excel") {
    reject("Kiểu file không phải Excel .xlsx.");
  }
  if (!startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04])) {
    if (looksLikeCsv(buffer)) {
      reject("Không chấp nhận file CSV. Dùng file .xlsx.");
    }
    reject("File không phải Excel .xlsx hợp lệ.");
  }
  inspectXlsxZip(buffer);
}

export {
  LTTP_EXCEL_MAX_BYTES,
  assertSafeLttpExcelUpload,
  inspectXlsxZip,
};
