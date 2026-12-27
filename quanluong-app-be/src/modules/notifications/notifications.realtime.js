let ioRef = null;

function setNotificationIo(io) {
  ioRef = io ?? null;
}

function emitNotificationToUser(userId, payload) {
  if (!ioRef || !userId) {
    return;
  }
  ioRef.to(`user:${userId}`).emit("notification:new", payload);
}

export { setNotificationIo, emitNotificationToUser };
