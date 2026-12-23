const token = sessionStorage.getItem("token");
const socket = io("http://localhost:3000", {
  auth: { token },
  autoConnect: false,
});
let currentUserId = null;

if (token) {
  try {
    const payload = token.split(".")[1];
    const decoded = JSON.parse(
      atob(payload.replace(/-/g, "+").replace(/_/g, "/")),
    );

    currentUserId = decoded.userId;
  } catch (error) {
    sessionStorage.removeItem("token");
    window.location.replace("login.html");
  }
}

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

// Display a message
function displayMessage(msg) {
  if (document.getElementById(`message-${msg.id}`)) {
    return;
  }
  const div = document.createElement("div");
  div.id = `message-${msg.id}`;
  div.className =
    Number(msg.senderId) === Number(currentUserId)
      ? "message sent"
      : "message received";

  const text = document.createElement("p");
  text.textContent = msg.message;

  const time = document.createElement("span");
  time.className = "timestamp";

  time.textContent = new Date(msg.createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  div.append(text, time);
  messages.appendChild(div);

  messages.scrollTop = messages.scrollHeight;
}

// Handle expired token
function logout() {
  sessionStorage.removeItem("token");
  window.location.replace("login.html");
}

// Retrieve saved messages
async function loadMessages() {
  try {
    const response = await fetch("/message/all", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (response.status === 401) {
      return logout();
    }

    if (!response.ok) {
      throw new Error("Failed to load messages");
    }

    const data = await response.json();

    messages.innerHTML = "";

    data.forEach(displayMessage);
  } catch (error) {
    alert("Unable to load messages");
  }
}

// Send and store message
messageForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const message = messageInput.value.trim();
  const receiverId = document.getElementById("receiverId").value;

  if (!message) return;

  if (!socket.connected) {
    alert("Server disconnected. Please try again.");
    return;
  }

  const button = messageForm.querySelector("button");
  button.disabled = true;

  const event = receiverId ? "new_message" : "sendMessage";

  const data = receiverId
    ? { receiverId: Number(receiverId), message }
    : { message };

  socket.timeout(10000).emit(event, data, (error, response) => {
    button.disabled = false;

    if (error) {
      alert("Delivery not confirmed.");
      return;
    }

    if (response?.success) {
      messageInput.value = "";
      messageInput.focus();
    } else {
      alert(response?.message || "Failed to send message");
    }
  });
});

// Search contacts
searchInput.addEventListener("input", () => {
  const query = searchInput.value.toLowerCase();

  contacts.forEach((contact) => {
    contact.style.display = contact.dataset.name.toLowerCase().includes(query)
      ? "flex"
      : "none";
  });
});

// Temporary saved messages view
chatName.textContent = "General Chat";
chatAvatar.textContent = "G";

document.querySelector(".chat-header p").textContent = "Community chat";

contacts.forEach((contact) => {
  contact.classList.remove("active");
});

// Logout
document.getElementById("logoutBtn").addEventListener("click", logout);

socket.on("newMessage", (msg) => {
  displayMessage(msg);
});
socket.on("new_message", (msg) => {
  const div = document.createElement("div");

  div.className =
    Number(msg.senderId) === Number(currentUserId)
      ? "message sent"
      : "message received";

  const label = document.createElement("small");
  label.textContent = `Private: User ${msg.senderId} → User ${msg.receiverId}`;
  label.style.color = "#128C7E";

  const text = document.createElement("p");
  text.textContent = msg.message;

  const time = document.createElement("span");
  time.className = "timestamp";

  time.textContent = new Date(msg.createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  div.append(label, text, time);

  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
});

socket.on("connect", () => {
  console.log("WebSocket connected");

  socket.timeout(5000).emit("join_room", (error, response) => {
    if (!error && response?.success) {
      console.log("Personal room joined successfully");
    } else {
      console.error("Failed to join personal room");
    }
  });

  loadMessages();
});

socket.on("connect_error", (error) => {
  console.error(error.message);

  if (error.message === "Unauthorized") {
    logout();
  }
});

if (token) {
  socket.connect();
}
