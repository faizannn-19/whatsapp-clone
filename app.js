require("dotenv").config();

const express = require("express");
const path = require("path");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

const sequelize = require("./config/database");
const userRoutes = require("./routes/user");
const messageRoutes = require("./routes/message");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  transports: ["websocket"],
});

app.set("io", io);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.redirect("/login.html");
});

app.use("/user", userRoutes);
app.use("/message", messageRoutes);

// Authenticate socket connections
io.use((socket, next) => {
  try {
    const token = socket.handshake.auth.token;

    socket.user = jwt.verify(token, process.env.JWT_SECRET);

    next();
  } catch (error) {
    next(new Error("Unauthorized"));
  }
});

// Socket connection
io.on("connection", (socket) => {
  console.log("User connected:", socket.user.userId);

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.user.userId);
  });
});

// Start server
sequelize
  .sync()
  .then(() => {
    console.log("Database connected successfully");

    server.listen(process.env.PORT, () => {
      console.log(`Server running on port ${process.env.PORT}`);
    });
  })
  .catch((error) => {
    console.log("Database connection failed:", error);
  });
