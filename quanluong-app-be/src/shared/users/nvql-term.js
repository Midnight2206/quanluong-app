import { originYearMonth, previousYearMonth, ymdFromDate } from "./user-unit-term.js";

function nvqlTermCoversDate(term, asOf) {
  const asOfYmd = ymdFromDate(asOf);
  const start = ymdFromDate(term?.startDate);
  if (!asOfYmd || !start || start > asOfYmd) {
    return false;
  }
  if (term?.endDate == null || term.endDate === "") {
    return true;
  }
  const end = ymdFromDate(term.endDate);
  return Boolean(end) && end >= asOfYmd;
}

function resolveNvqlStartMonth({ hasHistory, requestedMonth, isTransfer }) {
  if (isTransfer || hasHistory) {
    return requestedMonth;
  }
  return originYearMonth();
}

/** Dựng nhiệm kỳ NVQL từ UserUnitTerm — cùng quy tắc với migration backfill. */
function planNvqlTermsFromUnitHistory(unitTerms) {
  const list = Array.isArray(unitTerms) ? [...unitTerms] : [];
  list.sort((a, b) => ymdFromDate(a.effectiveDate).localeCompare(ymdFromDate(b.effectiveDate)));
  return list
    .filter((term) => Number(term.unitDepth ?? 1) === 1)
    .map((term) => {
      const next = list.find(
        (candidate) => ymdFromDate(candidate.effectiveDate) > ymdFromDate(term.effectiveDate),
      );
      const endDate = next
        ? `${previousYearMonth(ymdFromDate(next.effectiveDate).slice(0, 7))}-01`
        : null;
      return {
        unitId: Number(term.unitId),
        startDate: ymdFromDate(term.effectiveDate),
        endDate,
      };
    });
}

export { nvqlTermCoversDate, resolveNvqlStartMonth, planNvqlTermsFromUnitHistory };
