const express = require("express");
const router = express.Router();

const auth = require("../middleware/auth");
const upload = require("../middleware/upload");
const mediaController = require("../controllers/media");

router.post(
  "/upload",
  auth,
  upload.single("file"),
  mediaController.uploadMedia,
);

router.get("/url", auth, mediaController.getMediaUrl);

module.exports = router;
