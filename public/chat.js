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
const attachBtn = document.getElementById("attachBtn");
const mediaInput = document.getElementById("mediaInput");
const loadOlderBtn = document.getElementById("loadOlderBtn");

let oldestMessageId = null;
let loadingOlder = false;
let selectedFile = null;
let pendingMessages = [];
let sending = false;
const defaultPlaceholder = messageInput.placeholder;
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

  if (msg.mediaKey) {
    const attachment = document.createElement("div");
    attachment.textContent = "Loading attachment...";
    div.appendChild(attachment);
    renderMedia(msg, attachment);
  }
  if (msg.message) div.appendChild(text);
  div.appendChild(time);
  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
}

function renderHistory(history) {
  messages.innerHTML = "";

  const allMessages = [...history, ...pendingMessages].sort(
    (a, b) => Number(a.id) - Number(b.id),
  );

  allMessages.forEach(displayMessage);

  oldestMessageId = allMessages.length ? Number(allMessages[0].id) : null;

  loadOlderBtn.hidden = history.length < 50;
  loadOlderBtn.disabled = false;
  loadOlderBtn.textContent = "Load older messages";

  loadingOlder = false;
  pendingMessages = [];
  loadingChat = false;
}

function receiveMessage(msg) {
  if (loadingChat) {
    pendingMessages.push(msg);
  } else {
    displayMessage(msg);

    if (typeof generateSmartReplies === "function") {
      generateSmartReplies(msg);
    }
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
        contact.querySelector(".contact-info p").textContent =
          user.lastMessage || "📎 Attachment";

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

  resetAttachment();
  const version = ++chatVersion;
  if (typeof clearAISuggestions === "function") {
    clearAISuggestions();
  }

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
  resetAttachment();
  const version = ++chatVersion;
  if (typeof clearAISuggestions === "function") {
    clearAISuggestions();
  }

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
messageForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const message = messageInput.value.trim();
  const file = selectedFile;
  if ((!message && !file) || sending) return;
  if (!socket.connected || loadingChat || (activeUser && !activeRoom)) {
    alert("Please wait for the chat to connect.");
    return;
  }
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
  const button =
    messageForm.querySelector('button[type="submit"]') ||
    [...messageForm.querySelectorAll("button")].find((b) => b !== attachBtn);
  sending = true;
  if (button) button.disabled = true;
  attachBtn.disabled = true;
  try {
    if (file) {
      const uploaded = await uploadMedia(file);
      data.mediaKey = uploaded.mediaKey;
      data.fileName = uploaded.fileName;
    }
    if (version !== chatVersion || !socket.connected || loadingChat)
      throw new Error("Conversation changed. Please send again.");
    await new Promise((resolve, reject) => {
      socket.timeout(20000).emit(event, data, (error, response) => {
        if (error) return reject(new Error("Delivery not confirmed."));
        if (!response?.success)
          return reject(
            new Error(response?.message || "Failed to send message"),
          );
        resolve();
      });
    });
    if (version === chatVersion) {
      if (messageInput.value.trim() === message) messageInput.value = "";
      resetAttachment();
      messageInput.focus();
    }
  } catch (error) {
    alert(error.message);
  } finally {
    sending = false;
    if (button) button.disabled = false;
    attachBtn.disabled = false;
  }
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
  preview.textContent =
    message.message ||
    (message.mediaKey ? "📎 " + (message.fileName || "Attachment") : "");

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

  resetAttachment();
  const version = ++chatVersion;
  if (typeof clearAISuggestions === "function") {
    clearAISuggestions();
  }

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
attachBtn.addEventListener("click", () => {
  if (selectedFile) {
    resetAttachment();
    return;
  }
  mediaInput.click();
});

mediaInput.addEventListener("change", () => {
  const file = mediaInput.files[0];

  if (!file) return;

  if (file.size > 10 * 1024 * 1024) {
    alert("Maximum file size is 10 MB");
    resetAttachment();
    return;
  }

  selectedFile = file;

  attachBtn.textContent = "📎 ✓";
  attachBtn.title = `Remove ${file.name}`;

  messageInput.placeholder = `Caption for ${file.name}`;
});
async function uploadMedia(file) {
  const formData = new FormData();

  formData.append("file", file);

  const response = await fetch("/media/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  if (response.status === 401) {
    logout();
    throw new Error("Session expired");
  }

  if (!response.ok) {
    throw new Error("Failed to upload file");
  }

  return await response.json();
}

function resetAttachment() {
  selectedFile = null;
  mediaInput.value = "";
  attachBtn.textContent = "📎";
  attachBtn.title = "Attach file";
  messageInput.placeholder = defaultPlaceholder;
}

async function renderMedia(msg, container) {
  try {
    const response = await fetch(
      `/media/url?key=${encodeURIComponent(msg.mediaKey)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    if (response.status === 401) return logout();
    if (!response.ok) throw new Error("Unable to load attachment");
    const { url } = await response.json();
    container.textContent = "";
    const type = msg.mediaType || "";
    if (type.startsWith("image/")) {
      const img = document.createElement("img");
      img.src = url;
      img.alt = msg.fileName || "Image";
      img.style.cssText =
        "display:block;max-width:100%;width:260px;height:auto;border-radius:8px";

      container.appendChild(img);
    } else if (type.startsWith("video/")) {
      const video = document.createElement("video");
      video.src = url;
      video.controls = true;
      video.preload = "metadata";
      video.style.cssText =
        "display:block;max-width:100%;width:280px;border-radius:8px";
      container.appendChild(video);
    }
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "📎 " + (msg.fileName || "Open attachment");
    link.style.cssText = "display:block;overflow-wrap:anywhere;margin:5px 0";
    link.addEventListener("click", async (e) => {
      e.preventDefault();
      const tab = window.open("about:blank", "_blank");
      if (!tab) return alert("Allow popups to open the attachment.");
      tab.opener = null;
      try {
        const fresh = await fetch(
          `/media/url?key=${encodeURIComponent(msg.mediaKey)}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (!fresh.ok) throw new Error("Unable to open attachment");
        tab.location.href = (await fresh.json()).url;
      } catch (error) {
        tab.close();
        alert(error.message);
      }
    });
    container.appendChild(link);
  } catch (error) {
    container.textContent = "Attachment unavailable";
  }
}

if (token && currentUserId) socket.connect();
async function loadOlderMessages() {
  if (loadingOlder || loadingChat || !oldestMessageId) return;

  if (!socket.connected) {
    alert("Please wait for reconnection");
    return;
  }

  const version = chatVersion;

  loadingOlder = true;
  loadOlderBtn.disabled = true;
  loadOlderBtn.textContent = "Loading...";

  try {
    let history = [];

    if (activeGroup || activeUser) {
      const event = activeGroup
        ? "load_group_history"
        : "load_personal_history";

      const data = activeGroup
        ? {
            groupId: activeGroup.id,
            beforeId: oldestMessageId,
          }
        : {
            roomId: activeRoom,
            beforeId: oldestMessageId,
          };

      history = await new Promise((resolve, reject) => {
        socket.timeout(10000).emit(event, data, (error, response) => {
          if (error || !response?.success) {
            return reject(new Error("Failed to load older messages"));
          }

          resolve(response.messages || []);
        });
      });
    } else {
      const response = await fetch(`/message/all?beforeId=${oldestMessageId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 401) return logout();

      if (!response.ok) {
        throw new Error("Failed to load older messages");
      }

      history = await response.json();
    }

    if (version !== chatVersion) return;

    if (!history.length) {
      loadOlderBtn.hidden = true;
      return;
    }

    const previousHeight = messages.scrollHeight;
    const previousScroll = messages.scrollTop;

    const existingMessages = Array.from(messages.children);

    history.sort((a, b) => Number(a.id) - Number(b.id)).forEach(displayMessage);

    existingMessages.forEach((element) => {
      messages.appendChild(element);
    });

    oldestMessageId = Number(history[0].id);

    messages.scrollTop =
      messages.scrollHeight - previousHeight + previousScroll;

    loadOlderBtn.hidden = history.length < 50;
  } catch (error) {
    console.error(error);

    if (version === chatVersion) {
      alert("Unable to load older messages");
    }
  } finally {
    if (version === chatVersion) {
      loadingOlder = false;
      loadOlderBtn.disabled = false;
      loadOlderBtn.textContent = "Load older messages";
    }
  }
}

loadOlderBtn.addEventListener("click", loadOlderMessages);
