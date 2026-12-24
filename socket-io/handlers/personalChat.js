const User = require("../../models/user");
const PersonalMessage = require("../../models/personalMessage");
const ArchivedChat = require("../../models/archivedChat");
const { validateMedia } = require("../../services/media");
const getArchivedMessages = require("../../services/archiveHistory");
const { Op } = require("sequelize");

// Retrieve recent and archived personal messages
async function getPersonalHistory(roomId, beforeId = null) {
  const where = { roomId };

  if (beforeId) {
    where.id = {
      [Op.lt]: beforeId,
    };
  }

  const recentMessages = await PersonalMessage.findAll({
    where,
    order: [["id", "DESC"]],
    limit: 50,
  });

  const archivedMessages = await getArchivedMessages(
    "personal",
    { roomId },
    beforeId,
  );

  const uniqueMessages = new Map();

  archivedMessages.forEach((msg) => {
    uniqueMessages.set(Number(msg.id), msg);
  });

  recentMessages.forEach((msg) => {
    uniqueMessages.set(Number(msg.id), msg.toJSON());
  });

  return [...uniqueMessages.values()]
    .sort((a, b) => Number(b.id) - Number(a.id))
    .slice(0, 50)
    .reverse();
}

// Mark active and archived messages as read
async function markMessagesRead(roomId, userId) {
  await PersonalMessage.update(
    { isRead: true },
    {
      where: {
        roomId,
        receiverId: userId,
        isRead: false,
      },
    },
  );

  await ArchivedChat.update(
    { isRead: true },
    {
      where: {
        chatType: "personal",
        roomId,
        receiverId: userId,
        isRead: false,
      },
    },
  );
}

module.exports = (io, socket) => {
  // Join personal conversation
  socket.on("join_room", async (data, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};

    try {
      if (socket.user.exp * 1000 <= Date.now()) {
        return reply({
          success: false,
          message: "Session expired",
        });
      }

      const senderId = Number(socket.user.userId);
      const receiverId = Number(data?.receiverId);

      if (
        !Number.isInteger(receiverId) ||
        receiverId <= 0 ||
        senderId === receiverId
      ) {
        return reply({
          success: false,
          message: "Invalid recipient",
        });
      }

      const receiver = await User.findByPk(receiverId);

      if (!receiver) {
        return reply({
          success: false,
          message: "User not found",
        });
      }

      const roomId = `private:${Math.min(senderId, receiverId)}:${Math.max(senderId, receiverId)}`;

      if (socket.data.activeRoom) {
        await socket.leave(socket.data.activeRoom);
      }

      await socket.join(roomId);

      socket.data.activeRoom = roomId;
      socket.data.receiverId = receiverId;

      await markMessagesRead(roomId, senderId);

      const messages = await getPersonalHistory(roomId);

      reply({
        success: true,
        roomId,
        messages,
      });
    } catch (error) {
      console.error(error);

      reply({
        success: false,
        message: "Failed to join room",
      });
    }
  });

  // Load older personal messages
  socket.on("load_personal_history", async (data, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};

    try {
      const roomId = socket.data.activeRoom;
      const beforeId = Number(data?.beforeId);

      if (socket.user.exp * 1000 <= Date.now()) {
        return reply({
          success: false,
          message: "Session expired",
        });
      }

      if (
        !roomId ||
        data?.roomId !== roomId ||
        !socket.rooms.has(roomId) ||
        !Number.isSafeInteger(beforeId) ||
        beforeId <= 0
      ) {
        return reply({
          success: false,
          message: "Invalid history request",
        });
      }

      const messages = await getPersonalHistory(roomId, beforeId);

      reply({
        success: true,
        roomId,
        messages,
      });
    } catch (error) {
      console.error(error);

      reply({
        success: false,
        message: "Failed to load older messages",
      });
    }
  });

  // Mark messages as read
  socket.on("mark_read", async (data) => {
    try {
      const roomId = data?.roomId;

      if (socket.user.exp * 1000 <= Date.now()) return;

      if (
        !roomId ||
        socket.data.activeRoom !== roomId ||
        !socket.rooms.has(roomId)
      )
        return;

      await markMessagesRead(roomId, socket.user.userId);
    } catch (error) {
      console.error(error);
    }
  });

  // Leave personal conversation
  socket.on("leave_room", async () => {
    if (socket.data.activeRoom) {
      await socket.leave(socket.data.activeRoom);
    }

    socket.data.activeRoom = null;
    socket.data.receiverId = null;
  });

  // Send personal messages
  socket.on("new_message", async (data, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};

    try {
      if (socket.user.exp * 1000 <= Date.now()) {
        return reply({
          success: false,
          message: "Session expired",
        });
      }

      const roomId = socket.data.activeRoom;
      const receiverId = socket.data.receiverId;

      const message =
        typeof data?.message === "string" ? data.message.trim() : "";

      const mediaKey = data?.mediaKey;

      const fileName =
        typeof data?.fileName === "string" ? data.fileName.slice(0, 255) : null;

      if (
        !roomId ||
        data?.roomId !== roomId ||
        !socket.rooms.has(roomId) ||
        (!message && !mediaKey)
      ) {
        return reply({
          success: false,
          message: "Invalid message or room",
        });
      }

      const media = await validateMedia(mediaKey, socket.user.userId);

      if (socket.data.activeRoom !== roomId || !socket.rooms.has(roomId)) {
        return reply({
          success: false,
          message: "Conversation changed",
        });
      }

      const newMessage = await PersonalMessage.create({
        senderId: socket.user.userId,
        receiverId,
        roomId,
        message,
        ...media,
        fileName: mediaKey ? fileName : null,
      });

      io.to(roomId).emit("new_message", newMessage);

      const sender = await User.findByPk(socket.user.userId, {
        attributes: ["id", "name"],
      });

      io.to(`user:${receiverId}`).emit("personal_notification", {
        sender: sender.toJSON(),
        message: newMessage,
      });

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
