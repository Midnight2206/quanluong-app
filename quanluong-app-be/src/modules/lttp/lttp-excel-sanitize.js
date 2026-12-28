const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function stripHtml(value) {
  return String(value ?? "")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
}

function stripControlChars(value) {
  return String(value ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

function sanitizeExcelText(value, { maxLength } = {}) {
  const cleaned = stripControlChars(stripHtml(value))
    .replace(/[\t\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (maxLength != null && cleaned.length > maxLength) {
    return cleaned.slice(0, maxLength);
  }
  return cleaned;
}

function neutralizeExcelFormula(value) {
  const text = String(value ?? "");
  if (!text) return text;
  return FORMULA_PREFIX.test(text) ? `'${text}` : text;
}

function parseExcelNumber(value, { rejectNegative = false } = {}) {
  if (value == null || value === "") return null;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    if (rejectNegative && value < 0) return "negative";
    return value;
  }
  let raw = String(value).trim().replace(/\s/g, "");
  if (!raw) return null;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(raw)) {
    raw = raw.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(raw)) {
    raw = raw.replace(/,/g, "");
  } else if (/^-?\d+,\d+$/.test(raw)) {
    raw = raw.replace(",", ".");
  }
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  if (rejectNegative && n < 0) return "negative";
  return n;
}

export { neutralizeExcelFormula, parseExcelNumber, sanitizeExcelText };
