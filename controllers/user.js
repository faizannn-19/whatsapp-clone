const PersonalMessage = require("../models/personalMessage");
const User = require("../models/user");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { Op, UniqueConstraintError } = require("sequelize");

// Signup
exports.signup = async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    if (!name || !email || !phone || !password) {
      return res.status(400).json({
        message: "All fields are required",
      });
    }

    if (
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        message: "Invalid password length",
      });
    }

    const existingUser = await User.findOne({
      where: {
        [Op.or]: [{ email }, { phone }],
      },
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Email or phone already registered",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await User.create({
      name,
      email,
      phone,
      password: hashedPassword,
    });

    res.status(201).json({
      message: "Signup successful",
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      return res.status(409).json({
        message: "Email or phone already registered",
      });
    }

    res.status(500).json({
      message: "Signup failed",
    });
  }
};

// Login
exports.login = async (req, res) => {
  try {
    const { identifier, password } = req.body;

    if (!identifier || typeof password !== "string") {
      return res.status(400).json({
        message: "Email/phone and password are required",
      });
    }

    const user = await User.findOne({
      where: {
        [Op.or]: [{ email: identifier }, { phone: identifier }],
      },
    });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({
        message: "Invalid credentials",
      });
    }

    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, {
      expiresIn: "24h",
    });

    res.status(200).json({
      message: "Login successful",
      token,
    });
  } catch (error) {
    res.status(500).json({
      message: "Login failed",
    });
  }
};
exports.searchUsers = async (req, res) => {
  try {
    const query = String(req.query.query || "").trim();

    if (!query) {
      return res.status(400).json({
        message: "Enter an email or phone number",
      });
    }

    const users = await User.findAll({
      where: {
        [Op.or]: [{ email: query }, { phone: query }],
        id: {
          [Op.ne]: req.user.userId,
        },
      },
      attributes: ["id", "name"],
    });

    res.status(200).json(users);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to search users",
    });
  }
};
exports.getConversations = async (req, res) => {
  try {
    const userId = Number(req.user.userId);

    const messages = await PersonalMessage.findAll({
      where: {
        [Op.or]: [{ senderId: userId }, { receiverId: userId }],
      },
      order: [
        ["createdAt", "DESC"],
        ["id", "DESC"],
      ],
    });

    const conversations = new Map();

    for (const msg of messages) {
      const otherId =
        Number(msg.senderId) === userId ? msg.receiverId : msg.senderId;

      if (conversations.has(otherId)) continue;

      const user = await User.findByPk(otherId, {
        attributes: ["id", "name"],
      });

      if (user) {
        const unreadCount = await PersonalMessage.count({
          where: {
            senderId: otherId,
            receiverId: userId,
            isRead: false,
          },
        });

        conversations.set(otherId, {
          id: user.id,
          name: user.name,
          lastMessage: msg.message,
          createdAt: msg.createdAt,
          unreadCount,
        });
      }
    }

    res.status(200).json([...conversations.values()]);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to load conversations",
    });
  }
};
