import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";

mock.module("../../infra/database/prisma/prisma.client.js", {
  namedExports: { prisma: {} },
});

const { assignNvqlTerm, closeOpenNvqlTerms, findNvqlTermForUnitAtMonth } = await import(
  "./nvql-term.service.js"
);

function ymd(value) {
  if (!value) return null;
  if (typeof value === "string") return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

function createMemoryDb(seed = {}) {
  const users = (seed.users || []).map((row) => ({ ...row, type: { ...row.type } }));
  const terms = (seed.terms || []).map((row) => ({ ...row }));
  let nextId = seed.nextId || 1;
  const db = {
    users,
    terms,
    nvqlTerm: {
      async findFirst({ where } = {}) {
        return terms.find((row) => (where?.unitId == null || row.unitId === where.unitId)) || null;
      },
      async findMany({ where } = {}) {
        return terms
          .filter((row) => {
            if (where?.unitId != null && row.unitId !== where.unitId) return false;
            if (where?.userId != null && row.userId !== where.userId) return false;
            if (where?.endDate === null && row.endDate != null) return false;
            if (where?.startDate?.lte && ymd(row.startDate) > ymd(where.startDate.lte)) return false;
            if (where?.OR) {
              const asOf = where.startDate?.lte ? ymd(where.startDate.lte) : null;
              const open = row.endDate == null;
              const still = asOf && row.endDate && ymd(row.endDate) >= asOf;
              if (!open && !still) return false;
            }
            return true;
          })
          .map((row) => ({
            ...row,
            user: users.find((user) => user.id === row.userId) || null,
          }));
      },
      async create({ data }) {
        const row = { id: nextId++, endDate: null, ...data };
        terms.push(row);
        return { ...row };
      },
      async update({ where, data }) {
        const row = terms.find((item) => item.id === where.id);
        Object.assign(row, data);
        return { ...row };
      },
    },
    user: {
      async update({ where, data }) {
        const row = users.find((item) => item.id === where.id);
        if (data.typeId != null) {
          row.typeId = data.typeId;
          row.type = { name: data.typeId === 2 ? "user" : "nvql" };
        }
        return { ...row };
      },
    },
  };
  return db;
}

test("replace NVQL in the same unit from July: June keeps old, July gets new", async () => {
  const db = createMemoryDb({
    users: [
      { id: 1, type: { name: "nvql" }, deletedAt: null, profile: { fullName: "Cũ" } },
      { id: 2, type: { name: "user" }, deletedAt: null, profile: { fullName: "Mới" } },
    ],
    terms: [{ id: 1, userId: 1, unitId: 20, startDate: "2000-01-01", endDate: null }],
    nextId: 2,
  });
  const assigned = await assignNvqlTerm(
    {
      userId: 2,
      unitId: 20,
      yearMonth: "2026-07",
      confirmReplace: true,
      userTypeId: 2,
    },
    db,
  );
  assert.equal(assigned.conflict, null);
  const june = await findNvqlTermForUnitAtMonth(20, "2026-06", db);
  const july = await findNvqlTermForUnitAtMonth(20, "2026-07", db);
  assert.equal(june.userId, 1);
  assert.equal(july.userId, 2);
  assert.equal(db.users.find((user) => user.id === 1).type.name, "user");
});

test("demoting NVQL to user keeps historical term", async () => {
  const db = createMemoryDb({
    users: [{ id: 1, type: { name: "nvql" }, deletedAt: null, profile: { fullName: "Cũ" } }],
    terms: [{ id: 1, userId: 1, unitId: 20, startDate: "2000-01-01", endDate: null }],
  });
  await closeOpenNvqlTerms({ userId: 1, fromYearMonth: "2026-07" }, db);
  db.users[0].type = { name: "user" };
  const june = await findNvqlTermForUnitAtMonth(20, "2026-06", db);
  const july = await findNvqlTermForUnitAtMonth(20, "2026-07", db);
  assert.equal(june.userId, 1);
  assert.equal(july, null);
});

test("cannot overwrite a closed NVQL term in the past", async () => {
  const db = createMemoryDb({
    users: [
      { id: 1, type: { name: "user" }, deletedAt: null, profile: { fullName: "Cũ" } },
      { id: 2, type: { name: "user" }, deletedAt: null, profile: { fullName: "Mới" } },
    ],
    terms: [{ id: 1, userId: 1, unitId: 20, startDate: "2000-01-01", endDate: "2026-06-01" }],
    nextId: 2,
  });
  const assigned = await assignNvqlTerm(
    { userId: 2, unitId: 20, yearMonth: "2026-06", confirmReplace: true, userTypeId: 2 },
    db,
  );
  assert.equal(assigned.historical, true);
  const june = await findNvqlTermForUnitAtMonth(20, "2026-06", db);
  assert.equal(june.userId, 1);
});

test("transfer NVQL closes old unit and starts new unit from the transfer month", async () => {
  const db = createMemoryDb({
    users: [{ id: 1, type: { name: "nvql" }, deletedAt: null, profile: { fullName: "A" } }],
    terms: [{ id: 1, userId: 1, unitId: 20, startDate: "2000-01-01", endDate: null }],
    nextId: 2,
  });
  await assignNvqlTerm(
    { userId: 1, unitId: 21, yearMonth: "2026-07", isTransfer: true },
    db,
  );
  const juneOld = await findNvqlTermForUnitAtMonth(20, "2026-06", db);
  const julyOld = await findNvqlTermForUnitAtMonth(20, "2026-07", db);
  const juneNew = await findNvqlTermForUnitAtMonth(21, "2026-06", db);
  const julyNew = await findNvqlTermForUnitAtMonth(21, "2026-07", db);
  assert.equal(juneOld.userId, 1);
  assert.equal(julyOld, null);
  assert.equal(juneNew, null);
  assert.equal(julyNew.userId, 1);
});
