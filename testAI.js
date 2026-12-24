require("dotenv").config();

const { generateSuggestions } = require("./services/ai");

async function testAI() {
  console.log("Testing Predictive Typing...");

  const predictions = await generateSuggestions("Let's meet at", "predict");

  console.log("Predictions:", predictions);

  console.log("Testing Smart Replies...");

  const replies = await generateSuggestions(
    "Are you coming to the meeting?",
    "reply",
  );

  console.log("Smart Replies:", replies);

  console.log("Testing Personalization...");

  const casualReplies = await generateSuggestions(
    "Bro kal movie chale?",
    "reply",
    "friendly",
  );

  console.log("Friendly Replies:", casualReplies);
}

testAI();
