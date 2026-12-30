import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";

mock.module("../../infra/database/prisma/prisma.client.js", {
  namedExports: { prisma: {} },
});
mock.module("../units/unit-level.helpers.js", {
  namedExports: {
    getLevel1UnitId: async (id) => id,
  },
});

const { assignStorekeeperTerm, findStorekeeperTermForUnitAtMonth, resolveStorekeeperForUnitAtDate } =
  await import("./storekeeper-term.service.js");

function ymd(value) {
  if (!value) return null;
  if (typeof value === "string") return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

function createMemoryDb(seed = {}) {
  const users = (seed.users || []).map((row) => ({ ...row, type: { ...row.type }, profile: { ...row.profile } }));
  const units = (seed.units || []).map((row) => ({ ...row }));
  const terms = (seed.terms || []).map((row) => ({ ...row }));
  let nextId = seed.nextId || 1;
  return {
    users,
    units,
    terms,
    unit: {
      async findUnique({ where }) {
        return units.find((row) => row.id === where.id) || null;
      },
    },
    user: {
      async findFirst({ where }) {
        return (
          users.find((row) => {
            if (where?.id != null && row.id !== where.id) return false;
            if (where?.unitId != null && row.unitId !== where.unitId) return false;
            if (where?.deletedAt === null && row.deletedAt != null) return false;
            if (where?.isActive === true && row.isActive !== true) return false;
            return true;
          }) || null
        );
      },
      async findMany({ where }) {
        return users.filter((row) => {
          if (where?.unitId != null && row.unitId !== where.unitId) return false;
          if (where?.deletedAt === null && row.deletedAt != null) return false;
          if (where?.isActive === true && row.isActive !== true) return false;
          return true;
        });
      },
    },
    lttpWarehouseStorekeeperTerm: {
      async findFirst({ where } = {}) {
        return terms.find((row) => where?.unitId == null || row.unitId === where.unitId) || null;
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
  };
}

const actor = { typeName: "admin", unitId: 10, unitDepth: 0 };

test("first storekeeper applies from 2000-01; replace from July keeps June", async () => {
  const db = createMemoryDb({
    units: [{ id: 10, depth: 0 }],
    users: [
      {
        id: 1,
        unitId: 10,
        isActive: true,
        deletedAt: null,
        type: { name: "admin" },
        profile: { fullName: "Kho Cũ", rankAbbr: "Th/tá", signatureUrl: "/media/signatures/a.png" },
      },
      {
        id: 2,
        unitId: 10,
        isActive: true,
        deletedAt: null,
        type: { name: "user" },
        profile: { fullName: "Kho Mới", rankAbbr: "Úy", signatureUrl: null },
      },
    ],
  });

  const first = await assignStorekeeperTerm(
    { userId: 1, unitId: 10, yearMonth: "2026-07", actor },
    db,
  );
  assert.equal(first.startMonth, "2000-01");
  assert.equal(db.users[0].type.name, "admin");

  const second = await assignStorekeeperTerm(
    { userId: 2, unitId: 10, yearMonth: "2026-07", actor },
    db,
  );
  assert.equal(second.startMonth, "2026-07");
  assert.equal(db.users[1].type.name, "user");

  const june = await findStorekeeperTermForUnitAtMonth(10, "2026-06", db);
  const july = await findStorekeeperTermForUnitAtMonth(10, "2026-07", db);
  assert.equal(june.userId, 1);
  assert.equal(july.userId, 2);

  const juneResolved = await resolveStorekeeperForUnitAtDate(10, "2026-06-15", db);
  const julyResolved = await resolveStorekeeperForUnitAtDate(10, "2026-07-01", db);
  assert.equal(juneResolved.name, "Kho Cũ");
  assert.equal(juneResolved.signatureName, "Th/tá Kho Cũ");
  assert.equal(juneResolved.hasSignature, true);
  assert.equal(julyResolved.name, "Kho Mới");
  assert.equal(julyResolved.hasSignature, false);
});

test("rejects storekeeper assign on non level-1 depth and inactive user", async () => {
  const db = createMemoryDb({
    units: [
      { id: 10, depth: 0 },
      { id: 20, depth: 1 },
    ],
    users: [
      {
        id: 3,
        unitId: 10,
        isActive: false,
        deletedAt: null,
        type: { name: "user" },
        profile: { fullName: "Ngưng" },
      },
    ],
  });
  await assert.rejects(
    () => assignStorekeeperTerm({ userId: 3, unitId: 20, yearMonth: "2026-07", actor }, db),
    /cấp 1/,
  );
  await assert.rejects(
    () => assignStorekeeperTerm({ userId: 3, unitId: 10, yearMonth: "2026-07", actor }, db),
    /đang hoạt động/,
  );
});
