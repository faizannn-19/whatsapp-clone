const Message = require("../models/message");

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

// Retrieve messages
exports.getMessages = async (req, res) => {
  try {
    const messages = await Message.findAll({
      order: [
        ["createdAt", "ASC"],
        ["id", "ASC"],
      ],
    });

    res.status(200).json(messages);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to retrieve messages",
    });
  }
};
