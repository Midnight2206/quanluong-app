import assert from "node:assert/strict";
import test from "node:test";
import {
  neutralizeExcelFormula,
  parseExcelNumber,
  sanitizeExcelText,
} from "./lttp-excel-sanitize.js";

test("sanitizeExcelText strips HTML, script, and control characters", () => {
  assert.equal(sanitizeExcelText("  <b>Gạo</b>  "), "Gạo");
  assert.equal(sanitizeExcelText("<script>alert(1)</script>Thịt"), "Thịt");
  assert.equal(sanitizeExcelText("A\u0000B\u0007C"), "ABC");
  assert.equal(sanitizeExcelText("A\tB\nC"), "A B C");
});

test("neutralizeExcelFormula prefixes dangerous leading characters", () => {
  assert.equal(neutralizeExcelFormula("=1+1"), "'=1+1");
  assert.equal(neutralizeExcelFormula("+SUM(A1)"), "'+SUM(A1)");
  assert.equal(neutralizeExcelFormula("-2+3"), "'-2+3");
  assert.equal(neutralizeExcelFormula("@cmd"), "'@cmd");
  assert.equal(neutralizeExcelFormula("\t=1"), "'\t=1");
  assert.equal(neutralizeExcelFormula("\r=1"), "'\r=1");
  assert.equal(neutralizeExcelFormula("Gạo"), "Gạo");
});

test("sanitizeExcelText enforces max length after cleaning", () => {
  assert.equal(sanitizeExcelText("abcdef", { maxLength: 4 }), "abcd");
});

test("parseExcelNumber accepts clean numbers and rejects junk or negatives when asked", () => {
  assert.equal(parseExcelNumber("12.5"), 12.5);
  assert.equal(parseExcelNumber("1.234,5"), 1234.5);
  assert.equal(parseExcelNumber("1,234.50"), 1234.5);
  assert.equal(parseExcelNumber(""), null);
  assert.equal(parseExcelNumber("abc"), null);
  assert.equal(parseExcelNumber(-3, { rejectNegative: true }), "negative");
  assert.equal(parseExcelNumber("1e309"), null);
});
