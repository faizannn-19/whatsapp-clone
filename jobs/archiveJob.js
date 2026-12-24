const cron = require("node-cron");
const archiveChats = require("../services/archiveChat");

let isRunning = false;

async function runArchive() {
  if (isRunning) return;

  isRunning = true;

  try {
    console.log("Starting chat archiving...");

    await archiveChats();

    console.log("Chat archiving completed successfully");
  } catch (error) {
    console.error("Chat archiving failed:", error);
  } finally {
    isRunning = false;
  }
}

function startArchiveJob() {
  cron.schedule("0 0 * * *", runArchive, {
    timezone: "Asia/Kolkata",
  });

  console.log("Archive cron job scheduled");
}

module.exports = { startArchiveJob, runArchive };
