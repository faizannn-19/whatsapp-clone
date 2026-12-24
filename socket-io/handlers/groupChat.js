const GroupMember = require("../../models/groupMember");
const GroupMessage = require("../../models/groupMessage");
const User = require("../../models/user");

module.exports = (io, socket) => {
  socket.on("join_group", async (data, callback) => {
    try {
      const groupId = Number(data?.groupId);
      const userId = socket.user.userId;

      if (socket.user.exp * 1000 <= Date.now()) {
        return callback({ success: false });
      }

      const member = await GroupMember.findOne({
        where: { groupId, userId },
      });

      if (!member) {
        return callback({
          success: false,
          message: "You are not a group member",
        });
      }

      if (socket.data.activeGroup) {
        await socket.leave(socket.data.activeGroup);
      }

      const roomId = `group:${groupId}`;

      await socket.join(roomId);
      socket.data.activeGroup = roomId;

      const messages = await GroupMessage.findAll({
        where: { groupId },
        order: [
          ["createdAt", "ASC"],
          ["id", "ASC"],
        ],
      });

      const history = await Promise.all(
        messages.map(async (msg) => {
          const sender = await User.findByPk(msg.senderId);

          return {
            ...msg.toJSON(),
            senderName: sender?.name || "Unknown",
          };
        }),
      );

      callback({
        success: true,
        roomId,
        messages: history,
      });
    } catch (error) {
      console.error(error);
      callback({ success: false });
    }
  });
  socket.on("group_message", async (data, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};

    try {
      const groupId = Number(data?.groupId);
      const userId = socket.user.userId;
      const message = data?.message;
      const roomId = `group:${groupId}`;

      if (socket.user.exp * 1000 <= Date.now()) {
        return reply({ success: false });
      }

      if (
        !Number.isInteger(groupId) ||
        groupId <= 0 ||
        typeof message !== "string" ||
        !message.trim() ||
        socket.data.activeGroup !== roomId ||
        !socket.rooms.has(roomId)
      ) {
        return reply({ success: false });
      }

      const member = await GroupMember.findOne({
        where: { groupId, userId },
      });

      if (!member) {
        return reply({ success: false });
      }

      const newMessage = await GroupMessage.create({
        groupId,
        senderId: userId,
        message: message.trim(),
      });

      const sender = await User.findByPk(userId);

      io.to(roomId).emit("group_message", {
        ...newMessage.toJSON(),
        senderName: sender?.name || "Unknown",
      });

      reply({ success: true });
    } catch (error) {
      console.error(error);
      reply({ success: false });
    }
  });

  socket.on("leave_group", async () => {
    if (socket.data.activeGroup) {
      await socket.leave(socket.data.activeGroup);
      socket.data.activeGroup = null;
    }
  });
};
