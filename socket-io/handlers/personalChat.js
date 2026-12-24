const User = require("../../models/user");
const PersonalMessage = require("../../models/personalMessage");
const { validateMedia } = require("../../services/media");

module.exports = (io, socket) => {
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

      await PersonalMessage.update(
        { isRead: true },
        {
          where: {
            roomId,
            receiverId: senderId,
            isRead: false,
          },
        },
      );

      const messages = await PersonalMessage.findAll({
        where: { roomId },
        order: [
          ["createdAt", "ASC"],
          ["id", "ASC"],
        ],
      });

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

      await PersonalMessage.update(
        { isRead: true },
        {
          where: {
            roomId,
            receiverId: socket.user.userId,
            isRead: false,
          },
        },
      );
    } catch (error) {
      console.error(error);
    }
  });

  socket.on("leave_room", async () => {
    if (socket.data.activeRoom) {
      await socket.leave(socket.data.activeRoom);
    }

    socket.data.activeRoom = null;
    socket.data.receiverId = null;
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
