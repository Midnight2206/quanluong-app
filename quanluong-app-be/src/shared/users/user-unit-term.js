const SAIGON_TZ = "Asia/Saigon";
const YEAR_MONTH_RE = /^(\d{4})-(\d{2})$/;

function saigonYmd(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SAIGON_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function currentYearMonth(date = new Date()) {
  return saigonYmd(date).slice(0, 7);
}

function previousYearMonth(yearMonth) {
  const ym = parseYearMonth(yearMonth);
  if (!ym) {
    return null;
  }
  const year = Number(ym.slice(0, 4));
  const month = Number(ym.slice(5, 7));
  if (month === 1) {
    return `${year - 1}-12`;
  }
  return `${year}-${String(month - 1).padStart(2, "0")}`;
}

function parseYearMonth(value) {
  const raw = String(value ?? "").trim();
  const match = raw.match(YEAR_MONTH_RE);
  if (!match) {
    return null;
  }
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    return null;
  }
  return `${match[1]}-${match[2]}`;
}

function firstOfMonthDate(yearMonth) {
  const ym = parseYearMonth(yearMonth);
  if (!ym) {
    return null;
  }
  return new Date(`${ym}-01T00:00:00.000Z`);
}

function yearMonthFromDate(value) {
  if (!value) {
    return null;
  }
  if (typeof value === "string") {
    const ymd = value.slice(0, 10);
    return /^\d{4}-\d{2}/.test(ymd) ? ymd.slice(0, 7) : null;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString().slice(0, 7);
}

function ymdFromDate(value) {
  if (!value) {
    return "";
  }
  if (typeof value === "string") {
    return value.slice(0, 10);
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toISOString().slice(0, 10);
}

/** Mốc mới nhất có effectiveDate <= ngày (mặc định ngày 01 của tháng chứa `asOf`). */
function resolveUnitIdAtDate(terms, asOf) {
  const asOfYmd = ymdFromDate(asOf) || `${currentYearMonth()}-01`;
  const list = Array.isArray(terms) ? [...terms] : [];
  list.sort((a, b) => ymdFromDate(a.effectiveDate).localeCompare(ymdFromDate(b.effectiveDate)));
  let unitId = null;
  for (const term of list) {
    const effective = ymdFromDate(term.effectiveDate);
    if (!effective || effective > asOfYmd) {
      break;
    }
    unitId = Number(term.unitId);
  }
  return Number.isInteger(unitId) && unitId > 0 ? unitId : null;
}

/** Mốc gốc cố định — phiếu trước tháng tạo tài khoản vẫn tra được đơn vị. */
const ORIGIN_EFFECTIVE_DATE = "2000-01-01";
const ORIGIN_YEAR_MONTH = "2000-01";

function originYearMonth() {
  return ORIGIN_YEAR_MONTH;
}

export {
  SAIGON_TZ,
  saigonYmd,
  currentYearMonth,
  parseYearMonth,
  previousYearMonth,
  firstOfMonthDate,
  yearMonthFromDate,
  ymdFromDate,
  resolveUnitIdAtDate,
  ORIGIN_EFFECTIVE_DATE,
  ORIGIN_YEAR_MONTH,
  originYearMonth,
};
