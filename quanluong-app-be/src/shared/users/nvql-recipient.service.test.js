import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";

const nvqlFindMany = mock.fn(async () => []);
const userFindFirst = mock.fn(async () => null);

const prismaMock = {
  nvqlTerm: { findMany: nvqlFindMany },
  user: { findFirst: userFindFirst },
};

mock.module("../../infra/database/prisma/prisma.client.js", {
  namedExports: {
    prisma: prismaMock,
  },
});

const { resolveNvqlRecipient, findNvqlForUnitAtMonth, findCurrentNvqlForUnit } = await import(
  "./nvql-recipient.service.js"
);

function term({ userId, unitId, startDate, endDate = null, fullName, typeName = "user" }) {
  return {
    userId,
    unitId,
    startDate,
    endDate,
    user: {
      id: userId,
      username: `nvql${userId}`,
      unitId,
      deletedAt: null,
      isActive: true,
      type: { name: typeName },
      profile: { fullName, rankAbbr: "", department: "" },
    },
  };
}

test.beforeEach(() => {
  nvqlFindMany.mock.resetCalls();
  userFindFirst.mock.resetCalls();
  nvqlFindMany.mock.mockImplementation(async () => []);
  userFindFirst.mock.mockImplementation(async () => null);
});

test("replace NVQL from July keeps June recipient as the old user even after demotion", async () => {
  nvqlFindMany.mock.mockImplementation(async ({ where }) => {
    const month = where.startDate.lte.toISOString().slice(0, 10);
    const rows = [
      term({
        userId: 1,
        unitId: 20,
        startDate: "2000-01-01",
        endDate: "2026-06-01",
        fullName: "Nguyễn Văn A",
        typeName: "user",
      }),
      term({
        userId: 2,
        unitId: 20,
        startDate: "2026-07-01",
        endDate: null,
        fullName: "Trần Thị B",
        typeName: "nvql",
      }),
    ];
    return rows.filter((row) => {
      if (row.unitId !== where.unitId) return false;
      if (String(row.startDate).slice(0, 10) > month) return false;
      if (row.endDate && String(row.endDate).slice(0, 10) < month) return false;
      return true;
    });
  });
  const june = await findNvqlForUnitAtMonth(20, "2026-06");
  const july = await findNvqlForUnitAtMonth(20, "2026-07");
  assert.equal(june.id, 1);
  assert.equal(july.id, 2);
});

test("recipient falls back to current NVQL only when asked and month has none", async () => {
  nvqlFindMany.mock.mockImplementation(async () => []);
  userFindFirst.mock.mockImplementation(async () => ({
    id: 3,
    username: "nvql3",
    unitId: 30,
    profile: { fullName: "Lê Văn C", rankAbbr: "", department: "" },
  }));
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

test("current NVQL lookup uses type nvql, not historical role", async () => {
  userFindFirst.mock.mockImplementation(async ({ where }) => {
    assert.equal(where.type.name, "nvql");
    assert.equal(where.unitId, 20);
    return { id: 9, username: "now", unitId: 20, profile: { fullName: "NVQL nay" } };
  });
  const current = await findCurrentNvqlForUnit(20);
  assert.equal(current.id, 9);
});
