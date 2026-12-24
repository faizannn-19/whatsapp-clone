const express = require("express");
const { rateLimit } = require("express-rate-limit");

const auth = require("../middleware/auth");
const aiController = require("../controllers/ai");

const router = express.Router();

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  keyGenerator: (req) => String(req.user.userId),
  message: {
    message: "Too many AI requests. Please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post("/suggestions", auth, aiLimiter, aiController.getSuggestions);

module.exports = router;
