import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";
process.env.JWT_ACCESS_SECRET ||= "test-secret-test-secret-test-secret";
process.env.SESSION_SECRET ||= "test-session-test-session-test-session";

const { createMemoryDb } = await import("./notifications.memory-db.js");
const { notifyLevel2SlipCreated, notifyPriceChanged, notifyCommodityChanged } = await import("./notifications.events.js");

function user(id, unitId, typeName) {
  return {
    id,
    unitId,
    deletedAt: null,
    isActive: true,
    registrationStatus: "APPROVED",
    type: { name: typeName, permissions: [] },
    jobTitle: { permissions: [] },
  };
}

test("level-2 slip notifications are not collapsed across slips", async () => {
  const db = createMemoryDb({
    users: [user(1, 20, "user"), user(2, 20, "admin")],
  });
  db.unit = {
    findUnique: async () => ({ id: 20, depth: 1 }),
  };
  const first = await notifyLevel2SlipCreated(
    {
      unitId: 20,
      dateYmd: "2026-12-01",
      slipNo: 3,
      note: "gạo",
      href: "/so-sach-bep-an?tab=phieu-nhap-kho&date=2026-12-01",
      title: "Phiếu nhập kho mới",
    },
    db,
  );
  const second = await notifyLevel2SlipCreated(
    {
      unitId: 20,
      dateYmd: "2026-12-02",
      slipNo: 4,
      note: null,
      href: "/so-sach-bep-an?tab=phieu-xuat-kho&date=2026-12-02",
      title: "Phiếu xuất kho mới",
    },
    db,
  );
  assert.equal(first.length, 2);
  assert.equal(second.length, 2);
  assert.equal(db.state.notifications.length, 4);
  assert.match(db.state.notifications[0].body, /2026-12-01/);
  assert.match(db.state.notifications[0].body, /số phiếu 3/);
  assert.match(db.state.notifications[0].body, /gạo/);
});

test("issue slip create/update/delete notify the NVQL of the recipient unit", async () => {
  const { notifyNvqlIssueSlip } = await import("./notifications.events.js");
  const nvql = {
    id: 21,
    username: "nvql.a",
    unitId: 20,
    deletedAt: null,
    isActive: true,
    profile: { fullName: "NVQL A" },
    userUnitTerms: [{ unitId: 20, effectiveDate: "2026-01-01" }],
    type: { name: "nvql" },
  };
  const db = createMemoryDb({ users: [nvql, user(2, 20, "user")] });
  db.user.findMany = async ({ where } = {}) => {
    if (where?.type?.name === "nvql") return [nvql];
    return [nvql];
  };
  db.user.findFirst = async ({ where } = {}) => {
    if (where?.type?.name === "nvql" && where?.unitId === 20) return nvql;
    return null;
  };
  const created = await notifyNvqlIssueSlip(
    {
      recipientUnitId: 20,
      dateYmd: "2026-03-02",
      slipId: 44,
      slipNo: 5,
      note: null,
      kind: "created",
    },
    db,
  );
  const updated = await notifyNvqlIssueSlip(
    {
      recipientUnitId: 20,
      dateYmd: "2026-03-02",
      slipId: 44,
      slipNo: 5,
      kind: "updated",
    },
    db,
  );
  const deleted = await notifyNvqlIssueSlip(
    {
      recipientUnitId: 20,
      dateYmd: "2026-03-02",
      slipId: 44,
      slipNo: 5,
      kind: "deleted",
    },
    db,
  );
  assert.equal(created.length, 1);
  assert.equal(updated.length, 1);
  assert.equal(deleted.length, 1);
  assert.equal(db.state.notifications.every((row) => row.recipientUserId === 21), true);
  assert.equal(db.state.notifications[0].type, "slip.created");
  assert.equal(db.state.notifications[1].type, "slip.updated");
  assert.equal(db.state.notifications[2].type, "slip.deleted");
  assert.match(db.state.notifications[2].body, /Phiếu đã bị xóa/);
  assert.match(db.state.notifications[0].href, /slipId=44/);
});

test("level-1 price change notifies level-1 admins once per item", async () => {
  const db = createMemoryDb({
    users: [user(8, 1, "admin"), user(9, 1, "user")],
  });
  db.lttpCommodity = {
    findUnique: async ({ where }) => ({ id: where.id, code: "GAO", name: "Gạo" }),
  };
  const created = await notifyPriceChanged(
    {
      storageUnitId: 1,
      actorUserId: 9,
      changes: [
        { commodityId: 7, previousPrice: 10, newPrice: 12, effectiveDate: "2026-12-10" },
        { commodityId: 8, previousPrice: 20, newPrice: 21, effectiveDate: "2026-12-10" },
      ],
    },
    db,
  );
  assert.equal(created.length, 2);
  assert.equal(db.state.notifications.every((row) => row.recipientUserId === 8), true);
  assert.equal(created[0].href, "/dashboard/lttp/7");
  assert.equal(created[1].href, "/dashboard/lttp/8");
});

test("commodity attribute updates notify level-1 admins with item detail href", async () => {
  const db = createMemoryDb({
    users: [user(8, 1, "admin"), user(9, 1, "user")],
  });
  db.lttpCommodity = {
    findUnique: async ({ where }) => ({ id: where.id, code: "GAO", name: "Gạo" }),
  };
  const created = await notifyCommodityChanged(
    {
      storageUnitId: 1,
      actorUserId: 9,
      commodityId: 7,
      summary: "đổi tên",
    },
    db,
  );
  assert.equal(created.length, 1);
  assert.equal(db.state.notifications[0].recipientUserId, 8);
  assert.equal(created[0].href, "/dashboard/lttp/7");
  assert.equal(db.state.notifications[0].type, "commodity.changed");
});

