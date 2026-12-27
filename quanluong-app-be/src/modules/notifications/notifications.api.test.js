import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import express from "express";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";
process.env.JWT_ACCESS_SECRET ||= "test-secret-test-secret-test-secret";
process.env.SESSION_SECRET ||= "test-session-test-session-test-session";

const { errorMiddleware } = await import("../../middlewares/error.middleware.js");
const { asyncHandler } = await import("../../shared/utils/async-handler.js");
const { validateRequest } = await import("../../middlewares/validate-request.middleware.js");
const { respondCreated, respondSuccess } = await import("../../shared/utils/responders.js");
const { createMemoryDb } = await import("./notifications.memory-db.js");
const {
  broadcastNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} = await import("./notifications.service.js");
const {
  broadcastBodySchema,
  listNotificationsQuerySchema,
  notificationIdParamsSchema,
} = await import("./notifications.validator.js");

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

function listen(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, port });
    });
  });
}

async function request(port, { method, path, body, user }) {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      "x-test-user": JSON.stringify(user),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json();
  return { status: response.status, json };
}

function makeApp(db) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = JSON.parse(req.get("x-test-user") || "null");
    next();
  });
  app.get(
    "/api/notifications",
    validateRequest({ query: listNotificationsQuerySchema }),
    asyncHandler(async (req, res) => {
      const data = await listNotifications(req.user.id, req.validatedQuery || {}, db);
      return respondSuccess(res, { data });
    }),
  );
  app.post(
    "/api/notifications/read-all",
    asyncHandler(async (req, res) => {
      const data = await markAllNotificationsRead(req.user.id, db);
      return respondSuccess(res, { data });
    }),
  );
  app.post(
    "/api/notifications/broadcast",
    validateRequest({ body: broadcastBodySchema }),
    asyncHandler(async (req, res) => {
      if (req.user?.type?.name !== "superadmin") {
        const codes = (req.user?.permissions || []).map((row) => row.code || row);
        if (!codes.includes("notifications.broadcast") && req.user?.type?.name !== "admin") {
          return res.status(403).json({ success: false, message: "forbidden" });
        }
      }
      const data = await broadcastNotifications(req.user, req.validatedBody, db);
      return respondCreated(res, { data });
    }),
  );
  app.post(
    "/api/notifications/:id/read",
    validateRequest({ params: notificationIdParamsSchema }),
    asyncHandler(async (req, res) => {
      const data = await markNotificationRead(req.user.id, req.validatedParams.id, db);
      return respondSuccess(res, { data });
    }),
  );
  app.use(errorMiddleware);
  return app;
}

test("API lists, marks one, marks all, and blocks foreign ids", async () => {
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
        createdAt: new Date(),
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
        createdAt: new Date(),
      },
    ],
    nextId: 3,
  });
  const { server, port } = await listen(makeApp(db));
  try {
    const user = { id: 10, type: { name: "user" }, permissions: [] };
    const listed = await request(port, { method: "GET", path: "/api/notifications", user });
    assert.equal(listed.status, 200);
    assert.equal(listed.json.data.items.length, 1);
    assert.equal(listed.json.data.unreadCount, 1);

    const foreign = await request(port, { method: "POST", path: "/api/notifications/2/read", user });
    assert.equal(foreign.status, 404);

    const marked = await request(port, { method: "POST", path: "/api/notifications/1/read", user });
    assert.equal(marked.status, 200);
    assert.equal(marked.json.data.isRead, true);

    const all = await request(port, { method: "POST", path: "/api/notifications/read-all", user });
    assert.equal(all.status, 200);
  } finally {
    server.close();
  }
});

test("API broadcast authz: user forbidden, admin unit-only", async () => {
  const db = createMemoryDb({
    users: [
      kitchenUser(1, 7, "admin", ["notifications.broadcast"]),
      kitchenUser(2, 7, "user", []),
      kitchenUser(3, 8, "user", []),
    ],
  });
  const { server, port } = await listen(makeApp(db));
  try {
    const member = { id: 2, unitId: 7, type: { name: "user" }, permissions: [] };
    const denied = await request(port, {
      method: "POST",
      path: "/api/notifications/broadcast",
      user: member,
      body: { title: "Họp", body: "Chiều nay" },
    });
    assert.equal(denied.status, 403);

    const admin = {
      id: 1,
      unitId: 7,
      type: { name: "admin" },
      permissions: [{ code: "notifications.broadcast" }],
    };
    const cross = await request(port, {
      method: "POST",
      path: "/api/notifications/broadcast",
      user: admin,
      body: { title: "Họp", body: "Chiều nay", unitIds: [8] },
    });
    assert.equal(cross.status, 403);

    const ok = await request(port, {
      method: "POST",
      path: "/api/notifications/broadcast",
      user: admin,
      body: { title: "Họp", body: "Chiều nay" },
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.json.data.sent, 1);
  } finally {
    server.close();
  }
});
