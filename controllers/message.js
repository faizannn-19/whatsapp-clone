const Message = require("../models/message");
const { Op } = require("sequelize");
const getArchivedMessages = require("../services/archiveHistory");

// Send message
exports.sendMessage = async (req, res) => {
  try {
    const { message } = req.body;

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        message: "Message cannot be empty",
      });
    }

    const newMessage = await Message.create({
      senderId: req.user.userId,
      message: message.trim(),
    });

    const io = req.app.get("io");

    io.emit("newMessage", newMessage);

    res.status(201).json({
      message: "Message sent successfully",
      data: newMessage,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to send message",
    });
  }
};

// Retrieve recent and archived messages
exports.getMessages = async (req, res) => {
  try {
    const beforeId = req.query.beforeId ? Number(req.query.beforeId) : null;

    if (
      beforeId !== null &&
      (!Number.isSafeInteger(beforeId) || beforeId <= 0)
    ) {
      return res.status(400).json({
        message: "Invalid message ID",
      });
    }

    const where = {};

    if (beforeId) {
      where.id = {
        [Op.lt]: beforeId,
      };
    }

    const recentMessages = await Message.findAll({
      where,
      order: [["id", "DESC"]],
      limit: 50,
    });

    const archivedMessages = await getArchivedMessages(
      "community",
      {},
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

    res.status(200).json(messages);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to retrieve messages",
    });
  }
};
