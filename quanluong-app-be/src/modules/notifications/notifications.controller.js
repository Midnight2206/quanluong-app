import { respondCreated, respondSuccess } from "../../shared/utils/responders.js";
import {
  broadcastNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "./notifications.service.js";

async function listNotificationsController(req, res) {
  const data = await listNotifications(req.user.id, req.validatedQuery || {});
  return respondSuccess(res, { message: "Đã tải thông báo", data });
}

async function unreadCountController(req, res) {
  const data = await listNotifications(req.user.id, { limit: 1 });
  return respondSuccess(res, {
    message: "Đã tải số thông báo chưa đọc",
    data: { unreadCount: data.unreadCount },
  });
}

async function markReadController(req, res) {
  const data = await markNotificationRead(req.user.id, req.validatedParams.id);
  return respondSuccess(res, { message: "Đã đánh dấu đã đọc", data });
}

async function markAllReadController(req, res) {
  const data = await markAllNotificationsRead(req.user.id);
  return respondSuccess(res, { message: "Đã đánh dấu tất cả đã đọc", data });
}

async function broadcastController(req, res) {
  const data = await broadcastNotifications(req.user, req.validatedBody);
  return respondCreated(res, { message: "Đã gửi thông báo", data });
}

export {
  listNotificationsController,
  unreadCountController,
  markReadController,
  markAllReadController,
  broadcastController,
};
