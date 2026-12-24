const { generateSuggestions } = require("../services/ai");

exports.getSuggestions = async (req, res) => {
  try {
    const { text, type, tone } = req.body;

    if (typeof text !== "string" || !text.trim()) {
      return res.status(400).json({
        message: "Text is required",
      });
    }

    if (text.length > 500) {
      return res.status(400).json({
        message: "Text cannot exceed 500 characters",
      });
    }

    if (!["predict", "reply"].includes(type)) {
      return res.status(400).json({
        message: "Invalid suggestion type",
      });
    }

    const suggestions = await generateSuggestions(text, type, tone || "casual");

    res.set("Cache-Control", "no-store");

    return res.status(200).json({
      success: true,
      suggestions,
    });
  } catch (error) {
    console.error("AI controller error");

    return res.status(500).json({
      message: "Unable to generate suggestions",
    });
  }
};
