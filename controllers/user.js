const PersonalMessage = require("../models/personalMessage");
const ArchivedChat = require("../models/archivedChat");
const User = require("../models/user");
const sequelize = require("../config/database");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { Op, UniqueConstraintError, QueryTypes } = require("sequelize");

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

// Search users by email or phone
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

// Retrieve active and archived conversations
exports.getConversations = async (req, res) => {
  try {
    const userId = Number(req.user.userId);

    const personalTable = PersonalMessage.getTableName();
    const archivedTable = ArchivedChat.getTableName();
    const userTable = User.getTableName();

    const conversations = await sequelize.query(
      `
      WITH allMessages AS (
        SELECT
          id AS messageId,
          senderId,
          receiverId,
          createdAt,
          isRead,
          'active' AS sourceType
        FROM \`${personalTable}\`
        WHERE senderId = :userId
           OR receiverId = :userId

        UNION ALL

        SELECT
          originalId AS messageId,
          senderId,
          receiverId,
          originalCreatedAt AS createdAt,
          isRead,
          'archived' AS sourceType
        FROM \`${archivedTable}\`
        WHERE chatType = 'personal'
          AND (
            senderId = :userId
            OR receiverId = :userId
          )
      ),

      conversationMessages AS (
        SELECT
          *,
          CASE
            WHEN senderId = :userId THEN receiverId
            ELSE senderId
          END AS otherId
        FROM allMessages
      ),

      rankedMessages AS (
        SELECT
          *,
          ROW_NUMBER() OVER (
            PARTITION BY otherId
            ORDER BY createdAt DESC, messageId DESC
          ) AS rowNum,

          SUM(
            CASE
              WHEN receiverId = :userId AND isRead = 0
              THEN 1
              ELSE 0
            END
          ) OVER (
            PARTITION BY otherId
          ) AS unreadCount

        FROM conversationMessages
      )

      SELECT
        u.id,
        u.name,
        COALESCE(
          NULLIF(p.message, ''),
          NULLIF(a.message, ''),
          '📎 Attachment'
        ) AS lastMessage,
        r.createdAt,
        r.unreadCount

      FROM rankedMessages r

      JOIN \`${userTable}\` u
        ON u.id = r.otherId

      LEFT JOIN \`${personalTable}\` p
        ON r.sourceType = 'active'
        AND p.id = r.messageId

      LEFT JOIN \`${archivedTable}\` a
        ON r.sourceType = 'archived'
        AND a.originalId = r.messageId
        AND a.chatType = 'personal'

      WHERE r.rowNum = 1

      ORDER BY r.createdAt DESC, r.messageId DESC
      `,
      {
        replacements: { userId },
        type: QueryTypes.SELECT,
      },
    );

    res.status(200).json(
      conversations.map((conversation) => ({
        ...conversation,
        unreadCount: Number(conversation.unreadCount),
      })),
    );
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to load conversations",
    });
  }
};
