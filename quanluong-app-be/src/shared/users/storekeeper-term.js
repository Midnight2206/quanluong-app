import { originYearMonth } from "./user-unit-term.js";
import { nvqlTermCoversDate } from "./nvql-term.js";

function storekeeperTermCoversDate(term, asOf) {
  return nvqlTermCoversDate(term, asOf);
}

function resolveStorekeeperStartMonth({ hasHistory, requestedMonth }) {
  if (hasHistory) {
    return requestedMonth;
  }
  return originYearMonth();
}

/** Cấp 1 chỉ nhận depth 0 hoặc "0". */
function isLevel1Depth(depth) {
  if (typeof depth === "string") {
    return depth.trim() === "0";
  }
  return Number.isInteger(depth) && depth === 0;
}

export {
  storekeeperTermCoversDate,
  resolveStorekeeperStartMonth,
  isLevel1Depth,
};
