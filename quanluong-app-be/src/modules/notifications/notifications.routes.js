import express from "express";
import { asyncHandler } from "../../shared/utils/async-handler.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { permissionMiddleware } from "../../middlewares/permission.middleware.js";
import { validateRequest } from "../../middlewares/validate-request.middleware.js";
import { NOTIFICATIONS_ROUTE_DEFINITIONS } from "./notifications.route-definitions.js";
import {
  broadcastController,
  listNotificationsController,
  markAllReadController,
  markReadController,
  unreadCountController,
} from "./notifications.controller.js";
import {
  broadcastBodySchema,
  listNotificationsQuerySchema,
  notificationIdParamsSchema,
} from "./notifications.validator.js";

const notificationsRouter = express.Router();

const routePermissions = Object.fromEntries(
  NOTIFICATIONS_ROUTE_DEFINITIONS.map((routeDefinition) => [
    routeDefinition.key,
    routeDefinition.permission.code,
  ]),
);

notificationsRouter.use(authMiddleware);

notificationsRouter.get(
  "/",
  validateRequest({ query: listNotificationsQuerySchema }),
  asyncHandler(listNotificationsController),
);

notificationsRouter.get("/unread-count", asyncHandler(unreadCountController));

notificationsRouter.post("/read-all", asyncHandler(markAllReadController));

notificationsRouter.post(
  "/broadcast",
  permissionMiddleware([routePermissions.broadcastNotifications]),
  validateRequest({ body: broadcastBodySchema }),
  asyncHandler(broadcastController),
);

notificationsRouter.post(
  "/:id/read",
  validateRequest({ params: notificationIdParamsSchema }),
  asyncHandler(markReadController),
);

export { notificationsRouter };
