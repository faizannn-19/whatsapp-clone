const Message = require("../../models/message");
const { validateMedia } = require("../../services/media");

module.exports = (io, socket) => {
  socket.on("sendMessage", async (data, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};

    try {
      if (socket.user.exp * 1000 <= Date.now()) {
        return reply({
          success: false,
          message: "Session expired",
        });
      }

      const message =
        typeof data?.message === "string" ? data.message.trim() : "";

      const mediaKey = data?.mediaKey;
      const fileName =
        typeof data?.fileName === "string" ? data.fileName.slice(0, 255) : null;

      if (!message && !mediaKey) {
        return reply({
          success: false,
          message: "Message cannot be empty",
        });
      }

      const media = await validateMedia(mediaKey, socket.user.userId);

      const newMessage = await Message.create({
        senderId: socket.user.userId,
        message,
        ...media,
        fileName: mediaKey ? fileName : null,
      });

      io.emit("newMessage", newMessage);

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
