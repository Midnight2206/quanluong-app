import http from "node:http";
import { Server } from "socket.io";
import { createApp } from "./app/app.js";
import { enableAuditQueue } from "./infra/audit/audit-writer.js";
import { AUDIT_RETENTION_SCHEDULE, cleanupAuditLogs } from "./infra/audit/audit-retention.js";
import { config } from "./config/config.js";
import { registerChatSocket } from "./modules/chat/chat.socket.js";
import { setNotificationIo } from "./modules/notifications/notifications.realtime.js";
import { assertProductionEnvSafety } from "./config/validate-production-env.js";
import { ROUTE_PERMISSION_DEFINITIONS } from "./app/route-permissions.js";
import { registerSchedule } from "./infra/schedule/scheduler.js";
import { createRedisSessionStore } from "./infra/session/redis-session.store.js";
import { REFRESH_TOKEN_CLEANUP_SCHEDULE } from "./modules/auth/auth.constants.js";
import { bootstrapAuthSystem, cleanupExpiredRefreshTokens } from "./modules/auth/auth.service.js";
import { rebuildCommodityHabits } from "./modules/lttp/lttp-issue-slip-ai-backfill.js";
import { drainBackupNotify } from "./modules/system-backup/system-backup.notify.js";
import { INFRA_HEALTH_MAIL_SCHEDULE, runInfraHealthMail } from "./modules/system-infra/system-infra.alert-mail.js";
import { prisma } from "./infra/database/prisma/prisma.client.js";
import { logger } from "./shared/utils/logger.js";

async function bootstrapServer() {
  assertProductionEnvSafety();

  const sessionStore = await createRedisSessionStore();
  if (!sessionStore) {
    logger.warn(
      "Session store is in-memory (REDIS_URL unset); sessions are lost on process restart — expect 401 until re-login",
    );
  }

  if (config.google.clientId && config.google.redirectUri) {
    logger.info(
      { googleOAuthRedirectUri: config.google.redirectUri },
      "Google OAuth redirect URI (GOOGLE_REDIRECT_URI) — copy into GCP Authorized redirect URIs byte-for-byte; Error 400 redirect_uri_mismatch if mismatch",
    );
  }
  if (config.google.clientId && config.google.loginRedirectUri) {
    logger.info(
      { googleLoginRedirectUri: config.google.loginRedirectUri },
      "Google login redirect URI (GOOGLE_LOGIN_REDIRECT_URI) — add to GCP Authorized redirect URIs for sign-in",
    );
  }

  await enableAuditQueue();
  const app = createApp({ sessionStore: sessionStore ?? undefined });
  const apiServer = http.createServer(app);

  const socketCors = {
    origin: config.security.corsOrigins,
    credentials: true,
  };

  if (config.socket.useDedicatedServer) {
    const socketOnly = http.createServer((_req, res) => {
      res.statusCode = 404;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end("Socket.io only — use /socket.io");
    });
    const io = new Server(socketOnly, {
      path: "/socket.io",
      cors: socketCors,
    });
    registerChatSocket(io);
    setNotificationIo(io);
    socketOnly.listen(config.socket.port, () => {
      logger.info(
        { port: config.socket.port },
        "Socket.io dedicated listener (tách luồng khỏi REST)",
      );
    });
  } else {
    const io = new Server(apiServer, {
      path: "/socket.io",
      cors: socketCors,
    });
    registerChatSocket(io);
    setNotificationIo(io);
  }

  await bootstrapAuthSystem(ROUTE_PERMISSION_DEFINITIONS);

  registerSchedule(
    "0 2 * * *",
    async () => {
      const result = await rebuildCommodityHabits(prisma);
      logger.info(result, "Rebuilt LTTP commodity habits");
    },
    { name: "lttp-ai-habit-rebuild" },
  );

  registerSchedule(
    "* * * * *",
    () => drainBackupNotify(),
    { name: "backup-report-mail" },
  );

  registerSchedule(
    INFRA_HEALTH_MAIL_SCHEDULE,
    () => runInfraHealthMail(),
    { name: "infra-health-mail" },
  );

  registerSchedule(
    REFRESH_TOKEN_CLEANUP_SCHEDULE,
    async () => {
      const deletedCount = await cleanupExpiredRefreshTokens();
      logger.info({ deletedCount }, "Expired refresh tokens cleaned");
    },
    {
      name: "refresh-token-cleanup",
    },
  );

  registerSchedule(
    AUDIT_RETENTION_SCHEDULE,
    async () => {
      const deleted = await cleanupAuditLogs();
      logger.info({ deleted }, "Audit logs retention cleanup");
    },
    { name: "audit-log-retention" },
  );

  apiServer.listen(config.app.port, () => {
    logger.info(
      {
        port: config.app.port,
        socketDedicated: config.socket.useDedicatedServer,
        socketPort: config.socket.useDedicatedServer ? config.socket.port : config.app.port,
        env: config.app.env,
      },
      config.socket.useDedicatedServer
        ? "REST API started (Socket.io on separate port)"
        : "REST API + Socket.io on same port",
    );
  });
}

bootstrapServer().catch((error) => {
  logger.error({ err: error }, "Server bootstrap failed");
  process.exit(1);
});
