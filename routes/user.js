const express = require("express");
const userController = require("../controllers/user");
const auth = require("../middleware/auth");

const router = express.Router();

router.post("/signup", userController.signup);
router.post("/login", userController.login);

router.get("/search", auth, userController.searchUsers);
router.get("/conversations", auth, userController.getConversations);
module.exports = router;
