# FlashPlay

AI-powered learning game: upload study materials (PDF, Word, PowerPoint, notes) and study
them as flashcards and games (multiple choice, fill in the blanks, column matching), with points,
score tracking and review of wrong answers. Add friends, share decks in class groups with a
chat and a weekly ranking, and compete in challenges.

Senior Project 1, Assumption University of Thailand.

| Part | Technology | Folder |
|---|---|---|
| Frontend | Next.js (React, TypeScript, Tailwind CSS) | `client/` |
| Backend | Node.js, Express, TypeScript | `server/` |
| Database | MongoDB Atlas (Mongoose) | connection string in `server/.env` |
| AI | Google Gemini API (from milestone M3) | `server/src/services/ai` |

## Run locally (Windows, PowerShell)

Requirements: Node.js 22 or newer, and a MongoDB Atlas connection string
(see `../docs/run-locally.md`).

```powershell
# 1. API: first time only, copy the env template, paste the Atlas string into .env, install
cd server
Copy-Item .env.example .env
npm install
npm run dev          # http://localhost:4000/api/health

# 2. Client, in a second terminal
cd client
Copy-Item .env.example .env.local
npm install
npm run dev          # http://localhost:3000
```

The home page shows a green dot when the client, the API and the database are all connected.

## Scripts

| Folder | Command | What it does |
|---|---|---|
| `server/` | `npm run dev` | API with automatic restart on changes |
| `server/` | `npm test` | API tests (4 files at a time, each in its own `flashplay-test-N` database on the same cluster) |
| `server/` | `npm run build` / `npm start` | Compile to `dist/` and run it |
| `client/` | `npm run dev` | Next.js development server |
| `client/` | `npm run build` / `npm start` | Production build and run |
| `client/` | `npm run lint` | ESLint |
