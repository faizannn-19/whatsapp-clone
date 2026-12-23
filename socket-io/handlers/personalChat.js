const User = require("../../models/user");

module.exports = (io, socket) => {
  socket.on("join_room", async (callback) => {
    const reply = typeof callback === "function" ? callback : () => {};

    if (socket.user.exp * 1000 <= Date.now()) {
      return reply({ success: false });
    }

    const room = `user:${socket.user.userId}`;

    await socket.join(room);

    reply({ success: true });
  });

  socket.on("new_message", async (data, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};

    try {
      if (socket.user.exp * 1000 <= Date.now()) {
        return reply({
          success: false,
          message: "Session expired",
        });
      }

      const receiverId = Number(data?.receiverId);
      const message = data?.message;

      if (
        !Number.isInteger(receiverId) ||
        typeof message !== "string" ||
        !message.trim()
      ) {
        return reply({
          success: false,
          message: "Invalid message",
        });
      }

      const receiver = await User.findByPk(receiverId);

      if (!receiver) {
        return reply({
          success: false,
          message: "User not found",
        });
      }

      const personalMessage = {
        senderId: socket.user.userId,
        receiverId,
        message: message.trim(),
        createdAt: new Date(),
      };

      io.to(`user:${receiverId}`)
        .to(`user:${socket.user.userId}`)
        .emit("new_message", personalMessage);

      reply({ success: true });
    } catch (error) {
      console.error(error);

      reply({
        success: false,
        message: "Failed to send message",
      });
    }
  });
};
