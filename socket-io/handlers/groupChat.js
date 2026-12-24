const GroupMember = require("../../models/groupMember");
const GroupMessage = require("../../models/groupMessage");
const User = require("../../models/user");
const { validateMedia } = require("../../services/media");

module.exports = (io, socket) => {
  socket.on("join_group", async (data, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};

    try {
      const groupId = Number(data?.groupId);
      const userId = socket.user.userId;

      if (socket.user.exp * 1000 <= Date.now()) {
        return reply({ success: false });
      }

      if (!Number.isInteger(groupId) || groupId <= 0) {
        return reply({
          success: false,
          message: "Invalid group",
        });
      }

      const member = await GroupMember.findOne({
        where: { groupId, userId },
      });

      if (!member) {
        return reply({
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
          const sender = await User.findByPk(msg.senderId, {
            attributes: ["id", "name"],
          });

          return {
            ...msg.toJSON(),
            senderName: sender?.name || "Unknown",
          };
        }),
      );

      reply({
        success: true,
        roomId,
        messages: history,
      });
    } catch (error) {
      console.error(error);
      reply({ success: false });
    }
  });

  socket.on("group_message", async (data, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};

    try {
      const groupId = Number(data?.groupId);
      const userId = socket.user.userId;
      const roomId = `group:${groupId}`;

      const message =
        typeof data?.message === "string" ? data.message.trim() : "";

      const mediaKey = data?.mediaKey;

      const fileName =
        typeof data?.fileName === "string" ? data.fileName.slice(0, 255) : null;

      if (socket.user.exp * 1000 <= Date.now()) {
        return reply({ success: false });
      }

      if (
        !Number.isInteger(groupId) ||
        groupId <= 0 ||
        (!message && !mediaKey) ||
        socket.data.activeGroup !== roomId ||
        !socket.rooms.has(roomId)
      ) {
        return reply({
          success: false,
          message: "Invalid message or group",
        });
      }

      const member = await GroupMember.findOne({
        where: { groupId, userId },
      });

      if (!member) {
        return reply({
          success: false,
          message: "You are not a group member",
        });
      }

      const media = await validateMedia(mediaKey, userId);

      if (socket.data.activeGroup !== roomId || !socket.rooms.has(roomId)) {
        return reply({
          success: false,
          message: "Conversation changed",
        });
      }

      const newMessage = await GroupMessage.create({
        groupId,
        senderId: userId,
        message,
        ...media,
        fileName: mediaKey ? fileName : null,
      });

      const sender = await User.findByPk(userId, {
        attributes: ["id", "name"],
      });

      io.to(roomId).emit("group_message", {
        ...newMessage.toJSON(),
        senderName: sender?.name || "Unknown",
      });

      reply({ success: true });
    } catch (error) {
      console.error(error);

      reply({
        success: false,
        message: "Failed to send group message",
      });
    }
  });

  socket.on("leave_group", async () => {
    if (socket.data.activeGroup) {
      await socket.leave(socket.data.activeGroup);
      socket.data.activeGroup = null;
    }
  });
};
