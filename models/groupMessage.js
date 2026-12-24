const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const User = require("./user");
const Group = require("./group");

const GroupMessage = sequelize.define("groupMessage", {
  groupId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: Group,
      key: "id",
    },
  },
  senderId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: User,
      key: "id",
    },
  },
  message: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  mediaKey: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  mediaType: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  fileName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  fileSize: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
});

module.exports = GroupMessage;
