const token = sessionStorage.getItem("token");

if (!token) {
  window.location.replace("login.html");
}

const messages = document.getElementById("messages");
const messageForm = document.getElementById("messageForm");
const messageInput = document.getElementById("messageInput");
const contacts = document.querySelectorAll(".contact");
const searchInput = document.getElementById("searchInput");
const chatName = document.getElementById("chatName");
const chatAvatar = document.getElementById("chatAvatar");

let activeContact = "Rahul";

const chats = {
  Rahul: [
    { text: "Hey! How are you?", type: "received", time: "10:30 AM" },
    { text: "I'm good! How about you?", type: "sent", time: "10:31 AM" },
  ],
  Ahmed: [{ text: "Hello!", type: "received", time: "11:00 AM" }],
  Sarah: [{ text: "Thank you!", type: "received", time: "12:00 PM" }],
};

// Display messages
function renderMessages() {
  messages.innerHTML = '<div class="date-label">Today</div>';

  chats[activeContact].forEach((msg) => {
    const div = document.createElement("div");
    div.className = `message ${msg.type}`;

    const text = document.createElement("p");
    text.textContent = msg.text;

    const time = document.createElement("span");
    time.className = "timestamp";
    time.textContent = msg.time;

    div.append(text, time);
    messages.appendChild(div);
  });

  messages.scrollTop = messages.scrollHeight;
}

// Send message
messageForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const text = messageInput.value.trim();

  if (!text) return;

  const time = new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  chats[activeContact].push({
    text,
    type: "sent",
    time,
  });

  messageInput.value = "";
  renderMessages();
  messageInput.focus();
});

// Switch contacts
contacts.forEach((contact) => {
  contact.addEventListener("click", () => {
    contacts.forEach((c) => c.classList.remove("active"));

    contact.classList.add("active");

    activeContact = contact.dataset.name;

    chatName.textContent = activeContact;
    chatAvatar.textContent = activeContact[0];

    renderMessages();
  });
});

// Search contacts
searchInput.addEventListener("input", () => {
  const query = searchInput.value.toLowerCase();

  contacts.forEach((contact) => {
    const name = contact.dataset.name.toLowerCase();

    contact.style.display = name.includes(query) ? "flex" : "none";
  });
});

// Logout
document.getElementById("logoutBtn").addEventListener("click", () => {
  sessionStorage.removeItem("token");
  window.location.replace("login.html");
});

renderMessages();
