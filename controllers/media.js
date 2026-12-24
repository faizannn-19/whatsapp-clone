const { PutObjectCommand } = require("@aws-sdk/client-s3");
const { randomUUID } = require("crypto");
const s3 = require("../config/s3");
const { GetObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { Op } = require("sequelize");

const Message = require("../models/message");
const PersonalMessage = require("../models/personalMessage");
const GroupMessage = require("../models/groupMessage");
const GroupMember = require("../models/groupMember");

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
exports.getMediaUrl = async (req, res) => {
  try {
    const mediaKey = req.query.key;
    const userId = req.user.userId;

    if (typeof mediaKey !== "string" || !mediaKey) {
      return res.status(400).json({
        message: "Invalid media key",
      });
    }

    const communityMessage = await Message.findOne({
      where: { mediaKey },
    });

    const personalMessage = await PersonalMessage.findOne({
      where: {
        mediaKey,
        [Op.or]: [{ senderId: userId }, { receiverId: userId }],
      },
    });

    let allowed = Boolean(communityMessage || personalMessage);

    if (!allowed) {
      const memberships = await GroupMember.findAll({
        where: { userId },
      });

      const groupIds = memberships.map((member) => member.groupId);

      const groupMessage = await GroupMessage.findOne({
        where: {
          mediaKey,
          groupId: { [Op.in]: groupIds },
        },
      });

      allowed = Boolean(groupMessage);
    }

    if (!allowed) {
      return res.status(403).json({
        message: "Access denied",
      });
    }

    const url = await getSignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: process.env.AWS_BUCKET_NAME,
        Key: mediaKey,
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
