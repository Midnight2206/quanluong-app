import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";

const findMany = mock.fn(async () => []);

const prismaMock = {
  user: { findMany },
};

mock.module("../../infra/database/prisma/prisma.client.js", {
  namedExports: {
    prisma: prismaMock,
  },
});

const { resolveNvqlRecipient, findNvqlForUnitAtMonth } = await import("./nvql-recipient.service.js");

function nvql(id, unitId, terms, fullName) {
  return {
    id,
    username: `nvql${id}`,
    unitId,
    profile: { fullName, rankAbbr: "", department: "" },
    userUnitTerms: terms,
  };
}

test.beforeEach(() => {
  findMany.mock.resetCalls();
});

test("old slip uses NVQL of recipient unit at slip month", async () => {
  findMany.mock.mockImplementation(async () => [
    nvql(1, 20, [{ unitId: 20, effectiveDate: "2026-01-01" }], "Nguyễn Văn A"),
    nvql(2, 21, [{ unitId: 20, effectiveDate: "2026-01-01" }, { unitId: 21, effectiveDate: "2026-04-01" }], "Trần Thị B"),
  ]);
  const january = await findNvqlForUnitAtMonth(20, "2026-01");
  assert.equal(january.id, 1);
  const aprilUnit20 = await findNvqlForUnitAtMonth(20, "2026-04");
  assert.equal(aprilUnit20.id, 1);
  const aprilUnit21 = await findNvqlForUnitAtMonth(21, "2026-04");
  assert.equal(aprilUnit21.id, 2);
});

test("recipient falls back to current NVQL only when asked and month has none", async () => {
  findMany.mock.mockImplementation(async () => [
    nvql(3, 30, [{ unitId: 30, effectiveDate: "2026-06-01" }], "Lê Văn C"),
  ]);
  const missing = await resolveNvqlRecipient({ unitId: 30, asOfDate: "2026-01-15" });
  assert.equal(missing.user, null);
  const fallback = await resolveNvqlRecipient({
    unitId: 30,
    asOfDate: "2026-01-15",
    fallbackCurrent: true,
  });
  assert.equal(fallback.name, "Lê Văn C");
  assert.equal(fallback.source, "current");
});
