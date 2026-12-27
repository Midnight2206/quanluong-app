import { PERMISSIONS } from "../../shared/constants/permissions.js";
import { NOTIFICATIONS_MODULE_NAME } from "./notifications.constants.js";

const NOTIFICATIONS_ROUTE_DEFINITIONS = [
  {
    key: "broadcastNotifications",
    method: "POST",
    module: NOTIFICATIONS_MODULE_NAME,
    path: "/broadcast",
    pathRoute: "/api/notifications/broadcast",
    permission: {
      code: PERMISSIONS.NOTIFICATIONS_BROADCAST,
      name: "Broadcast notifications",
      description: "Send an in-app broadcast to a unit or the whole system.",
    },
  },
];

export { NOTIFICATIONS_ROUTE_DEFINITIONS };
