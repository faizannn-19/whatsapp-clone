const User = require("../models/user");
const Group = require("../models/group");
const GroupMember = require("../models/groupMember");
const sequelize = require("../config/database");

exports.createGroup = async (req, res) => {
  try {
    const name = req.body.name?.trim();
    const userId = req.user.userId;

    if (!name || name.length > 255) {
      return res.status(400).json({
        message: "Enter a valid group name",
      });
    }

    const group = await sequelize.transaction(async (t) => {
      const newGroup = await Group.create(
        {
          name,
          createdBy: userId,
        },
        { transaction: t },
      );

      await GroupMember.create(
        {
          groupId: newGroup.id,
          userId,
          role: "admin",
        },
        { transaction: t },
      );

      return newGroup;
    });

    res.status(201).json(group);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Failed to create group",
    });
  }
};
exports.addMember = async (req, res) => {
  try {
    const { groupId, userId } = req.body;

    const admin = await GroupMember.findOne({
      where: {
        groupId,
        userId: req.user.userId,
        role: "admin",
      },
    });

    if (!admin) {
      return res.status(403).json({
        message: "Only admins can add members",
      });
    }

    const user = await User.findByPk(userId);

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const [member, created] = await GroupMember.findOrCreate({
      where: { groupId, userId },
      defaults: { role: "member" },
    });

    if (!created) {
      return res.status(409).json({
        message: "User is already a member",
      });
    }
    const io = req.app.get("io");

    io.to(`user:${userId}`).emit("group_added", {
      groupId,
    });
    res.status(201).json({
      message: "Member added successfully",
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Failed to add member",
    });
  }
};
exports.getGroups = async (req, res) => {
  try {
    const memberships = await GroupMember.findAll({
      where: {
        userId: req.user.userId,
      },
    });

    const groups = await Promise.all(
      memberships.map(async (member) => {
        const group = await Group.findByPk(member.groupId);

        if (!group) return null;

        return {
          ...group.toJSON(),
          role: member.role,
        };
      }),
    );

    res.status(200).json(groups.filter(Boolean));
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Failed to load groups",
    });
  }
};
