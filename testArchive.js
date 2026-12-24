require("dotenv").config();

// Use only the testing database
process.env.DB_NAME = "whatsapp_archive_test";

const assert = require("node:assert/strict");
const sequelize = require("./config/database");
const User = require("./models/user");
const Message = require("./models/message");
const Group = require("./models/group");
const GroupMember = require("./models/groupMember");
const GroupMessage = require("./models/groupMessage");
const PersonalMessage = require("./models/personalMessage");
const ArchivedChat = require("./models/archivedChat");
const archiveChats = require("./services/archiveChat");

async function testArchive() {
  try {
    await sequelize.authenticate();

    const [rows] = await sequelize.query("SELECT DATABASE() AS db");

    if (rows[0].db !== "whatsapp_archive_test") {
      throw new Error("Incorrect testing database");
    }

    await sequelize.sync();

    console.log("Testing database connected");

    const oldDate = new Date(Date.now() - 48 * 60 * 60 * 1000);

    const suffix = Date.now();

    // Create test users
    const user1 = await User.create({
      name: "Test User One",
      email: `user1${suffix}@example.com`,
      phone: `1${String(suffix).slice(-9)}`,
      password: "test-account-disabled",
    });

    const user2 = await User.create({
      name: "Test User Two",
      email: `user2${suffix}@example.com`,
      phone: `2${String(suffix).slice(-9)}`,
      password: "test-account-disabled",
    });

    // Create test group
    const group = await Group.create({
      name: "Archive Test Group",
      createdBy: user1.id,
    });

    await GroupMember.create({
      groupId: group.id,
      userId: user1.id,
      role: "admin",
    });

    const roomId =
      `private:${Math.min(user1.id, user2.id)}:` +
      `${Math.max(user1.id, user2.id)}`;

    // Create old and recent community messages
    const oldCommunity = await Message.create({
      senderId: user1.id,
      message: "Old community message",
      createdAt: oldDate,
    });

    const recentCommunity = await Message.create({
      senderId: user1.id,
      message: "Recent community message",
    });

    // Create old and recent personal messages
    const oldPersonal = await PersonalMessage.create({
      senderId: user1.id,
      receiverId: user2.id,
      roomId,
      message: "Old personal message",
      createdAt: oldDate,
    });

    const recentPersonal = await PersonalMessage.create({
      senderId: user1.id,
      receiverId: user2.id,
      roomId,
      message: "Recent personal message",
    });

    // Create old and recent group messages
    const oldGroup = await GroupMessage.create({
      groupId: group.id,
      senderId: user1.id,
      message: "Old group message",
      createdAt: oldDate,
    });

    const recentGroup = await GroupMessage.create({
      groupId: group.id,
      senderId: user1.id,
      message: "Recent group message",
    });

    console.log("6 test messages created successfully");

    // Run archive service manually
    await archiveChats();

    // Verify archiving
    const tests = [
      [Message, "community", oldCommunity, recentCommunity],
      [PersonalMessage, "personal", oldPersonal, recentPersonal],
      [GroupMessage, "group", oldGroup, recentGroup],
    ];

    for (const [Model, type, oldMsg, recentMsg] of tests) {
      const archived = await ArchivedChat.findOne({
        where: {
          chatType: type,
          originalId: oldMsg.id,
        },
      });

      assert.ok(archived);
      assert.equal(archived.message, oldMsg.message);
      assert.equal(await Model.findByPk(oldMsg.id), null);
      assert.ok(await Model.findByPk(recentMsg.id));

      console.log(`${type} archive test passed`);
    }

    // Verify duplicate prevention
    const before = await ArchivedChat.count();

    await archiveChats();

    const after = await ArchivedChat.count();

    assert.equal(before, after);

    console.log("Duplicate prevention test passed");
    console.log("ALL ARCHIVE TESTS PASSED");
  } catch (error) {
    console.error("Archive test failed:", error);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

testArchive();
