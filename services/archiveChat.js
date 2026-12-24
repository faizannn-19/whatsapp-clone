const { Op } = require("sequelize");
const sequelize = require("../config/database");

const Message = require("../models/message");
const PersonalMessage = require("../models/personalMessage");
const GroupMessage = require("../models/groupMessage");
const ArchivedChat = require("../models/archivedChat");

async function archiveMessages(Model, chatType, cutoff) {
  let totalArchived = 0;

  while (true) {
    const count = await sequelize.transaction(async (t) => {
      const messages = await Model.findAll({
        where: {
          createdAt: {
            [Op.lt]: cutoff,
          },
        },
        order: [["id", "ASC"]],
        limit: 500,
        transaction: t,
        lock: t.LOCK.UPDATE,
      });

      if (messages.length === 0) return 0;

      const archivedMessages = messages.map((msg) => ({
        originalId: msg.id,
        chatType,
        senderId: msg.senderId,
        receiverId: msg.receiverId ?? null,
        groupId: msg.groupId ?? null,
        roomId: msg.roomId ?? null,
        message: msg.message,
        mediaKey: msg.mediaKey,
        mediaType: msg.mediaType,
        fileName: msg.fileName,
        fileSize: msg.fileSize,
        isRead: msg.isRead ?? null,
        originalCreatedAt: msg.createdAt,
        originalUpdatedAt: msg.updatedAt,
        archivedAt: new Date(),
      }));

      await ArchivedChat.bulkCreate(archivedMessages, {
        transaction: t,
      });

      const ids = messages.map((msg) => msg.id);

      const deleted = await Model.destroy({
        where: {
          id: {
            [Op.in]: ids,
          },
        },
        transaction: t,
      });

      if (deleted !== messages.length) {
        throw new Error("Archive count mismatch");
      }

      return deleted;
    });

    totalArchived += count;

    if (count < 500) break;
  }

  return totalArchived;
}

async function archiveChats() {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const community = await archiveMessages(Message, "community", cutoff);

  const personal = await archiveMessages(PersonalMessage, "personal", cutoff);

  const group = await archiveMessages(GroupMessage, "group", cutoff);

  console.log("Archived messages:", {
    community,
    personal,
    group,
  });
}

module.exports = archiveChats;
