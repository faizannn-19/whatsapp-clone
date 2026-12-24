const aiToggle = document.getElementById("aiToggle");
const aiTone = document.getElementById("aiTone");
const aiSuggestions = document.getElementById("aiSuggestions");
const aiStatus = document.getElementById("aiStatus");

let aiTimer = null;
let aiController = null;
let aiRequestId = 0;

// Clear previous suggestions
function clearAISuggestions() {
  clearTimeout(aiTimer);

  if (aiController) {
    aiController.abort();
    aiController = null;
  }

  aiRequestId++;
  aiSuggestions.replaceChildren();
  aiStatus.textContent = "";
}

// Request suggestions from Gemini
async function fetchAISuggestions(text, type) {
  if (!aiToggle.checked || !text.trim()) return;

  clearAISuggestions();

  const requestId = aiRequestId;
  const version = chatVersion;

  aiController = new AbortController();

  aiStatus.textContent = "✨ Gemini is thinking...";

  try {
    const response = await fetch("/ai/suggestions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        text: text.slice(-500),
        type,
        tone: aiTone.value,
      }),
      signal: aiController.signal,
    });

    if (response.status === 401) {
      return logout();
    }

    if (requestId !== aiRequestId || version !== chatVersion) {
      return;
    }

    if (response.status === 429) {
      aiStatus.textContent = "AI limit reached. Try again later.";
      return;
    }

    if (!response.ok) {
      throw new Error("AI request failed");
    }

    const data = await response.json();

    if (
      requestId !== aiRequestId ||
      version !== chatVersion ||
      !aiToggle.checked
    )
      return;

    aiStatus.textContent = "";

    if (!data.suggestions?.length) {
      aiStatus.textContent = "No suggestions available";
      return;
    }

    displayAISuggestions(data.suggestions, type);
  } catch (error) {
    if (error.name === "AbortError") return;

    if (requestId === aiRequestId && version === chatVersion) {
      aiStatus.textContent = "AI temporarily unavailable";
    }
  }
}

// Display clickable suggestions
function displayAISuggestions(suggestions, type) {
  aiSuggestions.replaceChildren();

  suggestions.forEach((suggestion) => {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = suggestion;

    button.addEventListener("click", () => {
      if (type === "predict") {
        messageInput.value = messageInput.value.trimEnd() + " " + suggestion;
      } else {
        messageInput.value = suggestion;
      }

      messageInput.focus();
      clearAISuggestions();
    });

    aiSuggestions.appendChild(button);
  });
}

// Predictive typing
messageInput.addEventListener("input", () => {
  clearAISuggestions();

  if (!aiToggle.checked) return;

  const text = messageInput.value.trim();

  if (text.length < 4) return;

  const version = chatVersion;

  aiTimer = setTimeout(() => {
    if (version === chatVersion) {
      fetchAISuggestions(text, "predict");
    }
  }, 1200);
});

// Smart replies
function generateSmartReplies(msg) {
  if (!aiToggle.checked) return;

  if (Number(msg.senderId) === Number(currentUserId)) return;

  if (messageInput.value.trim() || selectedFile) return;

  if (!msg.message?.trim()) return;

  clearAISuggestions();

  const version = chatVersion;

  aiTimer = setTimeout(() => {
    if (version === chatVersion && !messageInput.value.trim()) {
      fetchAISuggestions(msg.message, "reply");
    }
  }, 800);
}

// Enable or disable AI
aiToggle.addEventListener("change", () => {
  clearAISuggestions();

  if (aiToggle.checked) {
    aiStatus.textContent = "✨ AI suggestions enabled";
  }
});

// Save preferred tone
aiTone.value = localStorage.getItem(`aiTone-${currentUserId}`) || "casual";

aiTone.addEventListener("change", () => {
  localStorage.setItem(`aiTone-${currentUserId}`, aiTone.value);

  clearAISuggestions();
});

// Clear suggestions when sending
messageForm.addEventListener("submit", clearAISuggestions);
