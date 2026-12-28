import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";
process.env.JWT_ACCESS_SECRET ||= "test-secret-test-secret-test-secret";
process.env.SESSION_SECRET ||= "test-session-test-session-test-session";

const { resolveLogicalUnitId } = await import("./unit-data-scope.middleware.js");

const middlewareSource = readFileSync(new URL("./unit-data-scope.middleware.js", import.meta.url), "utf8");
const routesSource = readFileSync(
  new URL("../modules/lttp/lttp.routes.js", import.meta.url),
  "utf8",
);

test("validatedUnitIdOnly ignores raw query and body unitId", () => {
  const req = {
    validatedQuery: {},
    validatedBody: {},
    query: { unitId: "999" },
    body: { unitId: 999 },
    params: {},
    headers: { "x-target-unit-id": "10" },
    user: { unitId: 7 },
  };
  assert.equal(resolveLogicalUnitId(req, { validatedUnitIdOnly: true }), 10);
  assert.equal(resolveLogicalUnitId(req), 999);
});

test("item manage and price routes ignore unvalidated unitId", () => {
  assert.match(
    routesSource,
    /\/commodities\/:id\/manage[\s\S]*?validatedUnitIdOnly:\s*true/,
  );
  assert.match(
    routesSource,
    /\/commodities\/:id\/price[\s\S]*?validatedUnitIdOnly:\s*true/,
  );
});

test("unitDataScopeMiddleware supports resolveLogicalUnitFallback", () => {
  assert.match(middlewareSource, /resolveLogicalUnitFallback/);
  assert.match(middlewareSource, /fromRecord/);
});

test("print-pdf routes fall back to issue slip unitId", () => {
  assert.match(routesSource, /getIssueSlipUnitIdById/);
  assert.match(routesSource, /resolveIssueSlipLogicalUnitFromParams/);
  assert.match(routesSource, /resolveIssueSlipLogicalUnitFromPrintBatch/);
  assert.match(
    routesSource,
    /issue-slips\/:id\/print-pdf[\s\S]*?resolveLogicalUnitFallback:\s*resolveIssueSlipLogicalUnitFromParams/,
  );
  assert.match(
    routesSource,
    /issue-slips\/print-pdfs[\s\S]*?resolveLogicalUnitFallback:\s*resolveIssueSlipLogicalUnitFromPrintBatch/,
  );
});
