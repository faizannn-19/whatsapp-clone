const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const ArchivedChat = sequelize.define(
  "ArchivedChat",
  {
    id: {
      type: DataTypes.BIGINT,
      autoIncrement: true,
      primaryKey: true,
    },
    originalId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    chatType: {
      type: DataTypes.ENUM("community", "personal", "group"),
      allowNull: false,
    },
    senderId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    receiverId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    groupId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    roomId: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    mediaKey: DataTypes.STRING,
    mediaType: DataTypes.STRING,
    fileName: DataTypes.STRING,
    fileSize: DataTypes.INTEGER,
    isRead: DataTypes.BOOLEAN,
    originalCreatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    originalUpdatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    archivedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "ArchivedChat",
    timestamps: false,
    indexes: [
      {
        unique: true,
        fields: ["chatType", "originalId"],
      },
    ],
  },
);

module.exports = ArchivedChat;
