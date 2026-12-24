const ArchivedChat = require("../models/archivedChat");
const { Op } = require("sequelize");

async function getArchivedMessages(chatType, filters = {}, beforeId) {
  const where = {
    chatType,
    ...filters,
  };

  if (beforeId) {
    where.originalId = {
      [Op.lt]: beforeId,
    };
  }

  const messages = await ArchivedChat.findAll({
    where,
    order: [["originalId", "DESC"]],
    limit: 50,
  });

  return messages.reverse().map((msg) => ({
    id: msg.originalId,
    senderId: msg.senderId,
    receiverId: msg.receiverId,
    groupId: msg.groupId,
    roomId: msg.roomId,
    message: msg.message,
    mediaKey: msg.mediaKey,
    mediaType: msg.mediaType,
    fileName: msg.fileName,
    fileSize: msg.fileSize,
    isRead: msg.isRead,
    createdAt: msg.originalCreatedAt,
    updatedAt: msg.originalUpdatedAt,
  }));
}

module.exports = getArchivedMessages;
