require("dotenv").config();
require("./models/group");
require("./models/groupMember");
require("./models/groupMessage");

const express = require("express");
const path = require("path");
const http = require("http");
const groupRoutes = require("./routes/group");
const sequelize = require("./config/database");
const userRoutes = require("./routes/user");
const messageRoutes = require("./routes/message");
const initializeSocket = require("./socket-io");
const mediaRoutes = require("./routes/media");

const app = express();
const server = http.createServer(app);

const io = initializeSocket(server);

app.set("io", io);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.use("/group", groupRoutes);
app.use("/media", mediaRoutes);
app.get("/", (req, res) => {
  res.redirect("/login.html");
});

app.use("/user", userRoutes);
app.use("/message", messageRoutes);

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
