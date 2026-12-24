const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const User = require("./user");
const Group = require("./group");

const GroupMember = sequelize.define(
  "groupMember",
  {
    groupId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: Group,
        key: "id",
      },
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: User,
        key: "id",
      },
    },
    role: {
      type: DataTypes.ENUM("admin", "member"),
      defaultValue: "member",
      allowNull: false,
    },
  },
  {
    indexes: [
      {
        unique: true,
        fields: ["groupId", "userId"],
      },
    ],
  },
);

module.exports = GroupMember;
