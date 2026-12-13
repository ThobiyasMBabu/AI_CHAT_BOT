# Groqly AI Chat

An authenticated chatbot web app powered by Groq. The Groq API key remains on the server and is never sent to the browser.

## Run locally

1. Install Node.js 18 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env`.
4. Add your Groq API key to `.env`.
5. Run `npm start`.
6. Open `http://localhost:3000`.

## Deploy

The included `render.yaml` is ready for Render Blueprint deployment. Create a Render Blueprint from this repository, then enter your Groq API key when prompted. Render supplies `PORT` and generates a session secret.

For other hosts, set `GROQ_API_KEY`, `SESSION_SECRET`, `NODE_ENV=production`, and use `npm start`.

## Notes

- Accounts are stored in `data/users.json` with salted PBKDF2 password hashes.
- This simple file-backed setup is intended for a single server instance. For horizontal scaling or managed hosting with ephemeral disks, use a managed database.
