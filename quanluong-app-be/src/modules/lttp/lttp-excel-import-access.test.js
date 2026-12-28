import assert from "node:assert/strict";
import test from "node:test";
import { AppError } from "../../errors/app-error.js";
import { canViewLttpPartnerPrice } from "./lttp-partner-price-access.js";
import {
  assertLttpExcelImportActor,
  lttpExcelImportAccessMiddleware,
} from "./lttp-excel-import-access.js";

test("Excel import permission matches canViewLttpPartnerPrice 100%", () => {
  const actors = [
    { type: { name: "superadmin" } },
    { type: { name: "admin" }, unit: { depth: 0 } },
    { type: { name: "admin" }, unit: { depth: 1 } },
    { type: { name: "admin" }, unit: { depth: null } },
    { type: { name: "user" }, unit: { depth: 0 } },
    null,
  ];
  for (const actor of actors) {
    assert.equal(Boolean(canViewLttpPartnerPrice(actor)), canPass(actor));
  }
});

function canPass(actor) {
  try {
    assertLttpExcelImportActor(actor);
    return true;
  } catch {
    return false;
  }
}

test("non level-1 actor is rejected with 403", () => {
  assert.throws(
    () => assertLttpExcelImportActor({ type: { name: "admin" }, unit: { depth: 1 } }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );
});

test("admin with null unit depth cannot import Excel", () => {
  assert.equal(
    canViewLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: null } }),
    false,
  );
  assert.throws(
    () => assertLttpExcelImportActor({ type: { name: "admin" }, unit: { depth: null } }),
    (err) => err instanceof AppError && err.statusCode === 403,
  );
});

test("middleware calls next(403) before upload for unauthorized users", async () => {
  const req = { user: { type: { name: "user" }, unit: { depth: 0 } } };
  let captured = null;
  await new Promise((resolve) => {
    lttpExcelImportAccessMiddleware(req, {}, (err) => {
      captured = err;
      resolve();
    });
  });
  assert.equal(captured instanceof AppError, true);
  assert.equal(captured.statusCode, 403);
});
