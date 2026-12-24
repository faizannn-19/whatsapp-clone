const { PutObjectCommand, GetObjectCommand } = require("@aws-sdk/client-s3");

const { randomUUID } = require("crypto");
const s3 = require("../config/s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { Op } = require("sequelize");

const Message = require("../models/message");
const PersonalMessage = require("../models/personalMessage");
const GroupMessage = require("../models/groupMessage");
const GroupMember = require("../models/groupMember");
const ArchivedChat = require("../models/archivedChat");

// Upload media to AWS S3
exports.uploadMedia = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        message: "No file uploaded",
      });
    }

    const key = `uploads/${req.user.userId}/${randomUUID()}`;

    await s3.send(
      new PutObjectCommand({
        Bucket: process.env.AWS_BUCKET_NAME,
        Key: key,
        Body: req.file.buffer,
        ContentType: req.file.mimetype,
      }),
    );

    res.status(201).json({
      message: "File uploaded successfully",
      mediaKey: key,
      fileName: req.file.originalname,
      mediaType: req.file.mimetype,
      fileSize: req.file.size,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to upload file",
    });
  }
};

// Retrieve authorized media URL
exports.getMediaUrl = async (req, res) => {
  try {
    const mediaKey = req.query.key;
    const userId = req.user.userId;

    if (typeof mediaKey !== "string" || !mediaKey.trim()) {
      return res.status(400).json({
        message: "Invalid media key",
      });
    }

    // Check community messages
    const communityMessage = await Message.findOne({
      where: { mediaKey },
      attributes: ["mediaKey"],
    });

    // Check personal messages
    const personalMessage = await PersonalMessage.findOne({
      where: {
        mediaKey,
        [Op.or]: [{ senderId: userId }, { receiverId: userId }],
      },
      attributes: ["mediaKey"],
    });

    let authorizedMessage = communityMessage || personalMessage;

    if (!authorizedMessage) {
      // Retrieve user's group memberships
      const memberships = await GroupMember.findAll({
        where: { userId },
        attributes: ["groupId"],
      });

      const groupIds = memberships.map((member) => member.groupId);

      // Check active group messages
      if (groupIds.length > 0) {
        authorizedMessage = await GroupMessage.findOne({
          where: {
            mediaKey,
            groupId: {
              [Op.in]: groupIds,
            },
          },
          attributes: ["mediaKey"],
        });
      }

      // Check archived messages
      if (!authorizedMessage) {
        const conditions = [
          {
            chatType: "community",
          },
          {
            chatType: "personal",
            [Op.or]: [{ senderId: userId }, { receiverId: userId }],
          },
        ];

        if (groupIds.length > 0) {
          conditions.push({
            chatType: "group",
            groupId: {
              [Op.in]: groupIds,
            },
          });
        }

        authorizedMessage = await ArchivedChat.findOne({
          where: {
            mediaKey,
            [Op.or]: conditions,
          },
          attributes: ["mediaKey"],
        });
      }
    }

    if (!authorizedMessage || authorizedMessage.mediaKey !== mediaKey) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    // Generate temporary AWS S3 URL
    const url = await getSignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: process.env.AWS_BUCKET_NAME,
        Key: authorizedMessage.mediaKey,
      }),
      { expiresIn: 900 },
    );

    res.json({ url });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to retrieve media",
    });
  }
};
