const authView = document.querySelector("#auth-view");
const chatView = document.querySelector("#chat-view");
const authForm = document.querySelector("#auth-form");
const authError = document.querySelector("#auth-error");
const authSubmit = document.querySelector("#auth-submit");
const nameField = document.querySelector("#name-field");
const passwordInput = document.querySelector("#password");
const messagesElement = document.querySelector("#messages");
const chatForm = document.querySelector("#chat-form");
const chatInput = document.querySelector("#chat-input");
const sendButton = document.querySelector("#send-button");
const sidebar = document.querySelector(".sidebar");

let authMode = "login";
let conversation = [];

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function setAuthMode(mode) {
  authMode = mode;
  document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === mode));
  nameField.classList.toggle("hidden", mode !== "signup");
  document.querySelector("#name").required = mode === "signup";
  passwordInput.autocomplete = mode === "signup" ? "new-password" : "current-password";
  authSubmit.querySelector("span").textContent = mode === "signup" ? "Create account" : "Log in";
  document.querySelector("#auth-note").innerHTML =
    mode === "signup"
      ? 'Already have an account? <button id="switch-auth" type="button">Log in</button>'
      : 'New here? <button id="switch-auth" type="button">Create an account</button>';
  document.querySelector("#switch-auth").addEventListener("click", () =>
    setAuthMode(mode === "signup" ? "login" : "signup")
  );
  authError.textContent = "";
}

document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => setAuthMode(tab.dataset.tab)));
document.querySelector("#switch-auth").addEventListener("click", () => setAuthMode("signup"));

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authError.textContent = "";
  authSubmit.disabled = true;
  try {
    const payload = {
      email: document.querySelector("#email").value,
      password: passwordInput.value
    };
    if (authMode === "signup") payload.name = document.querySelector("#name").value;
    const data = await api(`/api/auth/${authMode}`, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    showChat(data.user);
  } catch (error) {
    authError.textContent = error.message;
  } finally {
    authSubmit.disabled = false;
  }
});

function showChat(user) {
  authView.classList.add("hidden");
  chatView.classList.remove("hidden");
  document.querySelector("#account-name").textContent = user.name;
  document.querySelector("#account-email").textContent = user.email;
  document.querySelector("#avatar").textContent = user.name.charAt(0).toUpperCase();
  chatInput.focus();
}

function resetChat() {
  conversation = [];
  messagesElement.innerHTML = `
    <div class="empty-state">
      <div class="empty-icon">✦</div>
      <h2>How can I help you today?</h2>
      <p>Ask a question, brainstorm an idea, or start with a suggestion.</p>
      <div class="suggestions">
        <button type="button" data-prompt="Explain quantum computing in simple terms">Explain a complex topic</button>
        <button type="button" data-prompt="Help me plan a productive day">Plan my day</button>
        <button type="button" data-prompt="Write a creative short story about a city in the clouds">Spark my creativity</button>
      </div>
    </div>`;
  bindSuggestions();
}

function bindSuggestions() {
  document.querySelectorAll("[data-prompt]").forEach((button) =>
    button.addEventListener("click", () => {
      chatInput.value = button.dataset.prompt;
      chatForm.requestSubmit();
    })
  );
}

function addMessage(role, content, isError = false) {
  const empty = messagesElement.querySelector(".empty-state");
  if (empty) empty.remove();
  const wrapper = document.createElement("div");
  wrapper.className = `message ${role}${isError ? " error" : ""}`;
  wrapper.innerHTML = `<div class="message-avatar">${role === "user" ? "Y" : "G"}</div><div class="message-content"></div>`;
  wrapper.querySelector(".message-content").textContent = content;
  messagesElement.append(wrapper);
  messagesElement.scrollTop = messagesElement.scrollHeight;
  return wrapper;
}

function addTyping() {
  const wrapper = document.createElement("div");
  wrapper.className = "message assistant";
  wrapper.innerHTML =
    '<div class="message-avatar">G</div><div class="message-content"><span class="typing"><i></i><i></i><i></i></span></div>';
  messagesElement.append(wrapper);
  messagesElement.scrollTop = messagesElement.scrollHeight;
  return wrapper;
}

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const content = chatInput.value.trim();
  if (!content || sendButton.disabled) return;

  chatInput.value = "";
  chatInput.style.height = "";
  addMessage("user", content);
  conversation.push({ role: "user", content });
  sendButton.disabled = true;
  const typing = addTyping();

  try {
    const data = await api("/api/chat", {
      method: "POST",
      body: JSON.stringify({ messages: conversation })
    });
    typing.remove();
    addMessage("assistant", data.reply);
    conversation.push({ role: "assistant", content: data.reply });
  } catch (error) {
    typing.remove();
    addMessage("assistant", error.message, true);
  } finally {
    sendButton.disabled = false;
    chatInput.focus();
  }
});

chatInput.addEventListener("input", () => {
  chatInput.style.height = "auto";
  chatInput.style.height = `${Math.min(chatInput.scrollHeight, 160)}px`;
});
chatInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

document.querySelector("#new-chat").addEventListener("click", resetChat);
document.querySelector("#menu-button").addEventListener("click", () => sidebar.classList.toggle("open"));
document.querySelector("#logout").addEventListener("click", async () => {
  await api("/api/auth/logout", { method: "POST", body: "{}" });
  chatView.classList.add("hidden");
  authView.classList.remove("hidden");
  resetChat();
});

bindSuggestions();

(async () => {
  try {
    const data = await api("/api/auth/me");
    showChat(data.user);
  } catch {
    authView.classList.remove("hidden");
  }
})();
