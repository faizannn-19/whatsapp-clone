const jwt = require("jsonwebtoken");

module.exports = (socket, next) => {
  try {
    const token = socket.handshake.auth.token;

    socket.user = jwt.verify(token, process.env.JWT_SECRET);

    next();
  } catch (error) {
    next(new Error("Unauthorized"));
  }
};
