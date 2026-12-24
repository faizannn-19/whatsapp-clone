const express = require("express");
const router = express.Router();

const groupController = require("../controllers/group");
const auth = require("../middleware/auth");

router.post("/create", auth, groupController.createGroup);

router.post("/add-member", auth, groupController.addMember);

router.get("/all", auth, groupController.getGroups);

module.exports = router;
