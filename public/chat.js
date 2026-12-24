const token = sessionStorage.getItem("token");

if (!token) {
  window.location.replace("login.html");
}

let currentUserId = null;

try {
  const payload = token.split(".")[1];
  currentUserId = JSON.parse(
    atob(payload.replace(/-/g, "+").replace(/_/g, "/")),
  ).userId;
} catch (error) {
  sessionStorage.removeItem("token");
  window.location.replace("login.html");
}

const socket = io({
  auth: { token },
  autoConnect: false,
});

const messages = document.getElementById("messages");
const messageForm = document.getElementById("messageForm");
const messageInput = document.getElementById("messageInput");
const searchInput = document.getElementById("searchInput");
const searchBtn = document.getElementById("searchBtn");
const searchResults = document.getElementById("searchResults");
const contactList = document.getElementById("contactList");
const communityChat = document.getElementById("communityChat");
const chatName = document.getElementById("chatName");
const chatAvatar = document.getElementById("chatAvatar");
const chatStatus = document.getElementById("chatStatus");
const createGroupBtn = document.getElementById("createGroupBtn");
const addMemberBtn = document.getElementById("addMemberBtn");

let activeGroup = null;

let activeUser = null;
let activeRoom = null;
let loadingChat = true;
let chatVersion = 0;

const unreadCounts = {};

function logout() {
  socket.disconnect();
  sessionStorage.removeItem("token");
  window.location.replace("login.html");
}

function displayMessage(msg) {
  const chatType = activeGroup
    ? "group"
    : activeUser
      ? "personal"
      : "community";

  const id = `${chatType}-message-${msg.id}`;

  if (document.getElementById(id)) return;

  const div = document.createElement("div");
  div.id = id;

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

  if (activeGroup && Number(msg.senderId) !== Number(currentUserId)) {
    const sender = document.createElement("span");

    sender.className = "sender-name";
    sender.textContent = msg.senderName || "Unknown";

    div.appendChild(sender);
  }

  div.append(text, time);
  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
}

function renderHistory(history) {
  messages.innerHTML = "";

  [...history, ...pendingMessages]
    .sort((a, b) => Number(a.id) - Number(b.id))
    .forEach(displayMessage);

  pendingMessages = [];
  loadingChat = false;
}

function receiveMessage(msg) {
  if (loadingChat) {
    pendingMessages.push(msg);
  } else {
    displayMessage(msg);
  }
}

// Search by email or phone number
async function searchUsers() {
  const query = searchInput.value.trim();

  if (!query) return;

  searchResults.textContent = "Searching...";

  try {
    const response = await fetch(
      `/user/search?query=${encodeURIComponent(query)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (response.status === 401) return logout();

    if (!response.ok) {
      throw new Error("Search failed");
    }

    const users = await response.json();
    searchResults.innerHTML = "";

    if (!users.length) {
      searchResults.textContent = "No user found";
      return;
    }

    users.forEach((user) => {
      const contact = createContact(user);

      contact.addEventListener("click", () => {
        addContact(user);
        openPersonalChat(user);
        searchResults.innerHTML = "";
        searchInput.value = "";
      });

      searchResults.appendChild(contact);
    });
  } catch (error) {
    searchResults.textContent = "Unable to search users";
  }
}
async function loadConversations() {
  try {
    const response = await fetch("/user/conversations", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (response.status === 401) return logout();

    if (!response.ok) {
      throw new Error("Failed to load conversations");
    }

    const users = await response.json();

    users.forEach((user) => {
      addContact(user);

      const contact = document.getElementById(`contact-${user.id}`);

      if (contact) {
        contact.querySelector(".contact-info p").textContent = user.lastMessage;

        unreadCounts[user.id] = Number(user.unreadCount) || 0;

        contact.querySelector(".unread-badge")?.remove();

        if (unreadCounts[user.id] > 0) {
          const badge = document.createElement("span");

          badge.className = "unread-badge";
          badge.textContent = unreadCounts[user.id];

          contact.appendChild(badge);
        }
      }
    });
  } catch (error) {
    console.error(error);
  }
}
function createContact(user) {
  const contact = document.createElement("div");
  contact.className = "contact";

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.textContent = user.name.charAt(0).toUpperCase();

  const info = document.createElement("div");
  info.className = "contact-info";

  const name = document.createElement("h3");
  name.textContent = user.name;

  const description = document.createElement("p");
  description.textContent = "Personal chat";

  info.append(name, description);
  contact.append(avatar, info);

  return contact;
}

function addContact(user) {
  if (document.getElementById(`contact-${user.id}`)) return;

  const contact = createContact(user);
  contact.id = `contact-${user.id}`;

  contact.addEventListener("click", () => {
    openPersonalChat(user);
  });

  contactList.appendChild(contact);
}

function highlightContact(id) {
  document.querySelectorAll(".contact").forEach((contact) => {
    contact.classList.remove("active");
  });

  document.getElementById(id)?.classList.add("active");
}

// Open personal conversation
function openPersonalChat(user) {
  if (!socket.connected || loadingChat) return;
  socket.emit("leave_group");
  activeGroup = null;
  addMemberBtn.style.display = "none";

  const version = ++chatVersion;

  activeUser = user;
  activeRoom = null;
  loadingChat = true;
  pendingMessages = [];

  messages.innerHTML = "";
  chatName.textContent = user.name;
  chatAvatar.textContent = user.name.charAt(0).toUpperCase();
  chatStatus.textContent = "Personal chat";

  highlightContact(`contact-${user.id}`);

  socket
    .timeout(10000)
    .emit("join_room", { receiverId: user.id }, (error, response) => {
      if (version !== chatVersion) return;

      if (error || !response?.success) {
        alert(response?.message || "Unable to open chat");
        openCommunityChat();
        return;
      }

      activeRoom = response.roomId;
      renderHistory(response.messages || []);
      unreadCounts[user.id] = 0;

      document
        .getElementById(`contact-${user.id}`)
        ?.querySelector(".unread-badge")
        ?.remove();
    });
}

// Open community conversation
async function openCommunityChat() {
  if (socket.connected) {
    socket.emit("leave_group");
  }

  activeGroup = null;
  addMemberBtn.style.display = "none";
  const version = ++chatVersion;

  if (socket.connected) {
    socket.emit("leave_room");
  }

  activeUser = null;
  activeRoom = null;
  loadingChat = true;
  pendingMessages = [];

  chatName.textContent = "General Chat";
  chatAvatar.textContent = "G";
  chatStatus.textContent = "Community chat";

  highlightContact("communityChat");
  messages.innerHTML = "";

  try {
    const response = await fetch("/message/all", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (response.status === 401) return logout();

    if (!response.ok) {
      throw new Error("Failed to load messages");
    }

    const data = await response.json();

    if (version !== chatVersion) return;

    renderHistory(data);
  } catch (error) {
    if (version !== chatVersion) return;

    loadingChat = false;
    alert("Unable to load community messages");
  }
}

// Send messages
messageForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const message = messageInput.value.trim();

  if (!message) return;

  if (!socket.connected || loadingChat) {
    alert("Please wait for the chat to connect.");
    return;
  }

  if (activeUser && !activeRoom) return;

  const button = messageForm.querySelector("button");
  button.disabled = true;

  const version = chatVersion;
  const event = activeGroup
    ? "group_message"
    : activeUser
      ? "new_message"
      : "sendMessage";

  const data = activeGroup
    ? { groupId: activeGroup.id, message }
    : activeUser
      ? { roomId: activeRoom, message }
      : { message };

  socket.timeout(10000).emit(event, data, (error, response) => {
    button.disabled = false;

    if (error) {
      alert("Delivery not confirmed.");
      return;
    }

    if (response?.success) {
      if (version === chatVersion && messageInput.value.trim() === message) {
        messageInput.value = "";
        messageInput.focus();
      }
    } else {
      alert(response?.message || "Failed to send message");
    }
  });
});

// Receive community messages
socket.on("newMessage", (msg) => {
  if (!activeUser && !activeGroup) {
    receiveMessage(msg);
  }
});

// Receive personal messages
socket.on("new_message", (msg) => {
  if (!activeUser) return;

  const expectedRoom = `private:${Math.min(currentUserId, activeUser.id)}:${Math.max(currentUserId, activeUser.id)}`;

  if (msg.roomId === expectedRoom) {
    receiveMessage(msg);

    if (Number(msg.receiverId) === Number(currentUserId)) {
      socket.emit("mark_read", {
        roomId: msg.roomId,
      });
    }
  }
});
socket.on("personal_notification", ({ sender, message }) => {
  addContact(sender);

  const contact = document.getElementById(`contact-${sender.id}`);

  if (!contact) return;

  const preview = contact.querySelector(".contact-info p");
  preview.textContent = message.message;

  if (Number(activeUser?.id) !== Number(sender.id)) {
    unreadCounts[sender.id] = (unreadCounts[sender.id] || 0) + 1;

    let badge = contact.querySelector(".unread-badge");

    if (!badge) {
      badge = document.createElement("span");
      badge.className = "unread-badge";
      contact.appendChild(badge);
    }

    badge.textContent = unreadCounts[sender.id];
  }

  communityChat.after(contact);
});
// Socket connection
socket.on("connect", () => {
  console.log("Socket connected");

  loadConversations();
  loadGroups();

  loadingChat = false;

  if (activeGroup) {
    openGroupChat(activeGroup);
  } else if (activeUser) {
    openPersonalChat(activeUser);
  } else {
    openCommunityChat();
  }
});

socket.on("connect_error", (error) => {
  console.error(error.message);

  if (error.message === "Unauthorized") {
    logout();
  }
});

searchBtn.addEventListener("click", searchUsers);

searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    searchUsers();
  }
});

communityChat.addEventListener("click", () => {
  if (!loadingChat) openCommunityChat();
});

document.getElementById("logoutBtn").addEventListener("click", logout);

if (token && currentUserId) {
  socket.connect();
}
createGroupBtn.addEventListener("click", async () => {
  const name = prompt("Enter group name:");

  if (!name || !name.trim()) return;

  try {
    const response = await fetch("/group/create", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: name.trim(),
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      alert(data.message || "Failed to create group");
      return;
    }

    addGroupContact({ ...data, role: "admin" });
    alert("Group created successfully!");
  } catch (error) {
    console.error(error);
    alert("Unable to create group");
  }
});
function addGroupContact(group) {
  if (document.getElementById(`group-${group.id}`)) return;

  const contact = createContact(group);

  contact.id = `group-${group.id}`;

  contact.querySelector(".contact-info p").textContent = "Group chat";

  contact.addEventListener("click", () => {
    openGroupChat(group);
  });

  contactList.appendChild(contact);
}

async function loadGroups() {
  try {
    const response = await fetch("/group/all", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) return;

    const groups = await response.json();

    groups.forEach(addGroupContact);
  } catch (error) {
    console.error(error);
  }
}
function openGroupChat(group) {
  if (!socket.connected || loadingChat) return;

  const version = ++chatVersion;

  socket.emit("leave_room");

  activeUser = null;
  activeRoom = null;
  activeGroup = group;
  loadingChat = true;
  pendingMessages = [];

  messages.innerHTML = "";

  chatName.textContent = group.name;
  chatAvatar.textContent = group.name.charAt(0).toUpperCase();
  chatStatus.textContent = "Group chat";

  addMemberBtn.style.display = group.role === "admin" ? "inline-block" : "none";

  highlightContact(`group-${group.id}`);

  socket
    .timeout(10000)
    .emit("join_group", { groupId: group.id }, (error, response) => {
      if (version !== chatVersion) return;

      if (error || !response?.success) {
        alert("Unable to open group");
        openCommunityChat();
        return;
      }

      renderHistory(response.messages || []);
    });
}
socket.on("group_message", (msg) => {
  if (activeGroup && Number(msg.groupId) === Number(activeGroup.id)) {
    receiveMessage(msg);
  }
});
addMemberBtn.addEventListener("click", async () => {
  if (!activeGroup || activeGroup.role !== "admin") return;

  const groupId = activeGroup.id;
  const query = prompt("Enter user's email or phone number:");

  if (!query || !query.trim()) return;

  try {
    const searchResponse = await fetch(
      `/user/search?query=${encodeURIComponent(query.trim())}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (!searchResponse.ok) {
      throw new Error("Search failed");
    }

    const users = await searchResponse.json();

    if (!users.length) {
      alert("User not found");
      return;
    }

    const user = users[0];

    if (!confirm(`Add ${user.name} to the group?`)) return;

    const response = await fetch("/group/add-member", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        groupId,
        userId: user.id,
      }),
    });

    const data = await response.json();

    alert(data.message);
  } catch (error) {
    console.error(error);
    alert("Unable to add member");
  }
});
socket.on("group_added", () => {
  loadGroups();
});
