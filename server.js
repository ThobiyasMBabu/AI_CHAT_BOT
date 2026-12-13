require("dotenv").config();

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");
const session = require("express-session");

const app = express();
const port = Number(process.env.PORT) || 3000;
const dataDirectory = path.join(__dirname, "data");
const usersFile = path.join(dataDirectory, "users.json");

if (!fs.existsSync(dataDirectory)) {
  fs.mkdirSync(dataDirectory, { recursive: true });
}
if (!fs.existsSync(usersFile)) {
  fs.writeFileSync(usersFile, "[]");
}

function readUsers() {
  return JSON.parse(fs.readFileSync(usersFile, "utf8"));
}

function writeUsers(users) {
  const temporaryFile = `${usersFile}.tmp`;
  fs.writeFileSync(temporaryFile, JSON.stringify(users, null, 2));
  fs.renameSync(temporaryFile, usersFile);
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 64, "sha512").toString("hex");
  return { hash, salt };
}

function verifyPassword(password, savedHash, salt) {
  const { hash } = hashPassword(password, salt);
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(savedHash, "hex"));
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function requireAuth(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ error: "Please log in to continue." });
  }
  next();
}

app.set("trust proxy", 1);
app.use(express.json({ limit: "20kb" }));
app.use(
  session({
    name: "groq_chat.sid",
    secret: process.env.SESSION_SECRET || "change-this-session-secret-before-deploying",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 24 * 60 * 60 * 1000
    }
  })
);

app.use(express.static(path.join(__dirname, "public")));

app.post("/api/auth/signup", (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
    return res.status(400).json({ error: "Use a valid email and a password of at least 8 characters." });
  }

  const users = readUsers();
  if (users.some((user) => user.email === email)) {
    return res.status(409).json({ error: "An account with this email already exists." });
  }

  const { hash, salt } = hashPassword(password);
  const user = {
    id: crypto.randomUUID(),
    name,
    email,
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: new Date().toISOString()
  };

  users.push(user);
  writeUsers(users);
  req.session.userId = user.id;
  res.status(201).json({ user: publicUser(user) });
});

app.post("/api/auth/login", (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const user = readUsers().find((entry) => entry.email === email);

  if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
    return res.status(401).json({ error: "Invalid email or password." });
  }

  req.session.userId = user.id;
  res.json({ user: publicUser(user) });
});

app.post("/api/auth/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("groq_chat.sid");
    res.json({ ok: true });
  });
});

app.get("/api/auth/me", (req, res) => {
  const user = readUsers().find((entry) => entry.id === req.session.userId);
  if (!user) {
    return res.status(401).json({ error: "Not authenticated." });
  }
  res.json({ user: publicUser(user) });
});

app.post("/api/chat", requireAuth, async (req, res) => {
  const messages = req.body.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 30) {
    return res.status(400).json({ error: "Send a valid conversation." });
  }

  const validMessages = messages.every(
    (message) =>
      message &&
      ["user", "assistant"].includes(message.role) &&
      typeof message.content === "string" &&
      message.content.trim().length > 0 &&
      message.content.length <= 4000
  );

  if (!validMessages) {
    return res.status(400).json({ error: "Messages must contain user or assistant text." });
  }

  if (!process.env.GROQ_API_KEY) {
    return res.status(503).json({ error: "Groq API key is not configured on the server." });
  }

  try {
    const groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
        messages: [
          {
            role: "system",
            content:
              "You are a helpful, concise AI assistant. Format answers clearly and avoid unnecessary verbosity."
          },
          ...messages
        ],
        temperature: 0.7,
        max_tokens: 1200
      })
    });

    const result = await groqResponse.json();
    if (!groqResponse.ok) {
      console.error("Groq API error:", result.error?.message || result);
      return res.status(502).json({ error: "The AI service is temporarily unavailable." });
    }

    const reply = result.choices?.[0]?.message?.content;
    if (!reply) {
      return res.status(502).json({ error: "The AI service returned an empty response." });
    }
    res.json({ reply });
  } catch (error) {
    console.error("Chat request failed:", error);
    res.status(502).json({ error: "Could not reach the AI service." });
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(port, () => {
  console.log(`Groq chatbot running at http://localhost:${port}`);
});
