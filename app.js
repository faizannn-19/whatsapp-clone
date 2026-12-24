require("dotenv").config();

require("./models/group");
require("./models/groupMember");
require("./models/groupMessage");
require("./models/archivedChat");

const express = require("express");
const path = require("path");
const http = require("http");
const aiRoutes = require("./routes/ai");
const groupRoutes = require("./routes/group");
const sequelize = require("./config/database");
const userRoutes = require("./routes/user");
const messageRoutes = require("./routes/message");
const mediaRoutes = require("./routes/media");

const initializeSocket = require("./socket-io");

const { startArchiveJob, runArchive } = require("./jobs/archiveJob");

const app = express();
const server = http.createServer(app);

// Initialize Socket.IO
const io = initializeSocket(server);

app.set("io", io);

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Default route
app.get("/", (req, res) => {
  res.redirect("/login.html");
});

// API routes
app.use("/user", userRoutes);
app.use("/message", messageRoutes);
app.use("/group", groupRoutes);
app.use("/media", mediaRoutes);
app.use("/ai", aiRoutes);

// Database connection
sequelize
  .sync()
  .then(() => {
    console.log("Database connected successfully");

    const PORT = process.env.PORT || 3000;

    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);

      // Enable automatic message archiving
      if (process.env.ENABLE_ARCHIVE === "true") {
        startArchiveJob();

        // Catch up after missed scheduled executions
        runArchive();
      } else {
        console.log("Automatic archiving is disabled");
      }
    });
  })
  .catch((error) => {
    console.error("Database connection failed:", error);
  });
