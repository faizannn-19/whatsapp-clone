const GroupMember = require("../../models/groupMember");
const GroupMessage = require("../../models/groupMessage");
const User = require("../../models/user");
const { validateMedia } = require("../../services/media");
const getArchivedMessages = require("../../services/archiveHistory");
const { Op } = require("sequelize");

// Retrieve recent and archived group messages
async function getGroupHistory(groupId, beforeId = null) {
  const where = { groupId };

  if (beforeId) {
    where.id = {
      [Op.lt]: beforeId,
    };
  }

  const recentMessages = await GroupMessage.findAll({
    where,
    order: [["id", "DESC"]],
    limit: 50,
  });

  const archivedMessages = await getArchivedMessages(
    "group",
    { groupId },
    beforeId,
  );

  const uniqueMessages = new Map();

  archivedMessages.forEach((msg) => {
    uniqueMessages.set(Number(msg.id), msg);
  });

  recentMessages.forEach((msg) => {
    uniqueMessages.set(Number(msg.id), msg.toJSON());
  });

  const messages = [...uniqueMessages.values()]
    .sort((a, b) => Number(b.id) - Number(a.id))
    .slice(0, 50)
    .reverse();

  // Retrieve sender names in a single query
  const senderIds = [...new Set(messages.map((msg) => msg.senderId))];

  const senders = await User.findAll({
    where: {
      id: {
        [Op.in]: senderIds,
      },
    },
    attributes: ["id", "name"],
  });

  const senderMap = new Map(
    senders.map((sender) => [Number(sender.id), sender.name]),
  );

  return messages.map((msg) => ({
    ...msg,
    senderName: senderMap.get(Number(msg.senderId)) || "Unknown",
  }));
}

module.exports = (io, socket) => {
  // Join group conversation
  socket.on("join_group", async (data, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};

    try {
      const groupId = Number(data?.groupId);
      const userId = socket.user.userId;

      if (socket.user.exp * 1000 <= Date.now()) {
        return reply({
          success: false,
          message: "Session expired",
        });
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

      const messages = await getGroupHistory(groupId);

      reply({
        success: true,
        roomId,
        messages,
      });
    } catch (error) {
      console.error(error);

      reply({
        success: false,
        message: "Failed to join group",
      });
    }
  });

  // Load older group messages
  socket.on("load_group_history", async (data, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};

    try {
      const groupId = Number(data?.groupId);
      const beforeId = Number(data?.beforeId);
      const userId = socket.user.userId;
      const roomId = `group:${groupId}`;

      if (socket.user.exp * 1000 <= Date.now()) {
        return reply({
          success: false,
          message: "Session expired",
        });
      }

      if (
        !Number.isInteger(groupId) ||
        groupId <= 0 ||
        !Number.isSafeInteger(beforeId) ||
        beforeId <= 0 ||
        socket.data.activeGroup !== roomId ||
        !socket.rooms.has(roomId)
      ) {
        return reply({
          success: false,
          message: "Invalid history request",
        });
      }

      const member = await GroupMember.findOne({
        where: { groupId, userId },
      });

      if (!member) {
        return reply({
          success: false,
          message: "Access denied",
        });
      }

      const messages = await getGroupHistory(groupId, beforeId);

      reply({
        success: true,
        roomId,
        messages,
      });
    } catch (error) {
      console.error(error);

      reply({
        success: false,
        message: "Failed to load group history",
      });
    }
  });

  // Send group messages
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
        return reply({
          success: false,
          message: "Session expired",
        });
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

  // Leave group conversation
  socket.on("leave_group", async () => {
    if (socket.data.activeGroup) {
      await socket.leave(socket.data.activeGroup);
      socket.data.activeGroup = null;
    }
  });
};
