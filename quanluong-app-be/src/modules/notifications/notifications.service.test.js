import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";
process.env.JWT_ACCESS_SECRET ||= "test-secret-test-secret-test-secret";
process.env.SESSION_SECRET ||= "test-session-test-session-test-session";

const { createMemoryDb } = await import("./notifications.memory-db.js");
const {
  broadcastNotifications,
  createForRecipients,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} = await import("./notifications.service.js");
const { notifyStockFromPaperDay, stockAlertsFromDay } = await import("./notifications.events.js");
const { NOTIFICATION_TYPES } = await import("./notifications.constants.js");

function kitchenUser(id, unitId, typeName, permCodes) {
  return {
    id,
    unitId,
    deletedAt: null,
    isActive: true,
    registrationStatus: "APPROVED",
    type: {
      name: typeName,
      permissions: permCodes.map((code) => ({ permission: { code } })),
    },
    jobTitle: { permissions: [] },
  };
}

test("list and mark read stay scoped to the recipient", async () => {
  const db = createMemoryDb({
    notifications: [
      {
        id: 1,
        recipientUserId: 10,
        type: "broadcast",
        severity: "info",
        title: "A",
        body: "one",
        href: "/thong-bao",
        readAt: null,
        createdAt: new Date("2026-12-01T00:00:00.000Z"),
      },
      {
        id: 2,
        recipientUserId: 11,
        type: "broadcast",
        severity: "info",
        title: "B",
        body: "two",
        href: "/thong-bao",
        readAt: null,
        createdAt: new Date("2026-12-01T00:00:00.000Z"),
      },
    ],
    nextId: 3,
  });

  const listed = await listNotifications(10, {}, db);
  assert.equal(listed.items.length, 1);
  assert.equal(listed.items[0].id, 1);
  assert.equal(listed.unreadCount, 1);

  await assert.rejects(() => markNotificationRead(10, 2, db), (error) => error.statusCode === 404);

  const marked = await markNotificationRead(10, 1, db);
  assert.equal(marked.isRead, true);
  const after = await listNotifications(10, {}, db);
  assert.equal(after.unreadCount, 0);

  await markAllNotificationsRead(11, db);
  const other = await listNotifications(11, {}, db);
  assert.equal(other.unreadCount, 0);
});

test("dedupe key skips a second identical alert", async () => {
  const db = createMemoryDb({
    users: [kitchenUser(10, 7, "user", ["kitchenBooks.view"])],
  });
  const payload = {
    type: NOTIFICATION_TYPES.STOCK_NEGATIVE,
    title: "Tồn kho âm",
    body: "Gạo âm",
    href: "/so-sach-bep-an",
    unitId: 7,
    dedupeKey: "stock-neg:7:1:2026-12-01",
  };
  const first = await createForRecipients(db.state.users, payload, db);
  const second = await createForRecipients(db.state.users, payload, db);
  assert.equal(first.length, 1);
  assert.equal(second.length, 0);
  assert.equal(db.state.notifications.length, 1);
});

test("stock helper flags negative and low lines", () => {
  const alerts = stockAlertsFromDay({
    lines: [
      { commodityId: "1", name: "Gạo", uom: "kg", close: -2, outQty: 3 },
      { commodityId: "2", name: "Muối", uom: "kg", close: 1, outQty: 4 },
      { commodityId: "3", name: "Đường", uom: "kg", close: 9, outQty: 1 },
    ],
  });
  assert.deepEqual(
    alerts.map((row) => row.kind),
    ["negative", "low"],
  );
});

test("stock notify writes once per commodity and day", async () => {
  const db = createMemoryDb({
    users: [kitchenUser(10, 7, "user", ["kitchenBooks.view"])],
  });
  const day = {
    date: "2026-12-01",
    lines: [{ commodityId: "1", name: "Gạo", uom: "kg", close: -1, outQty: 2 }],
  };
  await notifyStockFromPaperDay({ unitId: 7, dateYmd: "2026-12-01", day, actorUserId: 99 }, db);
  await notifyStockFromPaperDay({ unitId: 7, dateYmd: "2026-12-01", day, actorUserId: 99 }, db);
  assert.equal(db.state.notifications.length, 1);
  assert.equal(db.state.notifications[0].type, NOTIFICATION_TYPES.STOCK_NEGATIVE);
});

test("unit admin cannot broadcast outside own unit", async () => {
  const db = createMemoryDb({
    users: [
      kitchenUser(1, 7, "admin", ["notifications.broadcast"]),
      kitchenUser(2, 7, "user", []),
      kitchenUser(3, 8, "user", []),
    ],
  });
  const admin = db.state.users[0];
  await assert.rejects(
    () =>
      broadcastNotifications(
        admin,
        { title: "Họp", body: "Chiều nay", unitIds: [8] },
        db,
      ),
    (error) => error.statusCode === 403,
  );
  const sent = await broadcastNotifications(admin, { title: "Họp", body: "Chiều nay" }, db);
  assert.equal(sent.sent, 1);
  assert.equal(db.state.notifications[0].recipientUserId, 2);
});

test("regular user cannot broadcast", async () => {
  const db = createMemoryDb({
    users: [kitchenUser(2, 7, "user", [])],
  });
  await assert.rejects(
    () => broadcastNotifications(db.state.users[0], { title: "X", body: "Y" }, db),
    (error) => error.statusCode === 403,
  );
});

test("superadmin can broadcast to selected units", async () => {
  const db = createMemoryDb({
    users: [
      kitchenUser(9, null, "superadmin", []),
      kitchenUser(2, 7, "user", []),
      kitchenUser(3, 8, "user", []),
    ],
  });
  const sent = await broadcastNotifications(
    db.state.users[0],
    { title: "Lịch", body: "Nghỉ", unitIds: [8] },
    db,
  );
  assert.equal(sent.sent, 1);
  assert.equal(db.state.notifications[0].recipientUserId, 3);

  await assert.rejects(
    () => broadcastNotifications(db.state.users[0], { title: "Lịch", body: "Nghỉ" }, db),
    (error) => error.statusCode === 400,
  );
});
