const groupChatHandler = require("./handlers/groupChat");
const personalChatHandler = require("./handlers/personalChat");
const { Server } = require("socket.io");
const authMiddleware = require("./middleware");
const chatHandler = require("./handlers/chat");

module.exports = (server) => {
  const io = new Server(server);

  io.use(authMiddleware);

  io.on("connection", (socket) => {
    console.log("User connected:", socket.user.userId);

    // Join a dedicated notification room
    socket.join(`user:${socket.user.userId}`);

    chatHandler(io, socket);
    personalChatHandler(io, socket);
    groupChatHandler(io, socket);

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.user.userId);
    });
  });

  return io;
};
