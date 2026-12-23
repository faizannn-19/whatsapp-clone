const Message = require("../../models/message");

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

      const message = data?.message;

      if (typeof message !== "string" || !message.trim()) {
        return reply({
          success: false,
          message: "Message cannot be empty",
        });
      }

      const newMessage = await Message.create({
        senderId: socket.user.userId,
        message: message.trim(),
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
