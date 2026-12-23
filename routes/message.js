const express = require("express");
const messageController = require("../controllers/message");
const auth = require("../middleware/auth");

const router = express.Router();

router.post("/send", auth, messageController.sendMessage);
router.get("/all", auth, messageController.getMessages);

module.exports = router;
