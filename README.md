# Frem2 Chess

A full-stack chess web application featuring 1 vs. AI gameplay powered by Stockfish, a real-time blunder-checking assistant ("pirate cat"), persistent move logging, and personal move pattern analysis.

> **Status:** Active development — core gameplay, move logging, and pattern analysis are functional; live deployment and UI polish are currently in progress.

---

## Features

- **1 vs. AI & Local Gameplay:** Play against Stockfish or in local hotseat mode with check and checkmate indicators.
- **Pirate Cat Move Coach:** Quietly evaluates each proposed move using a short Stockfish search before it is applied. Ordinary moves go through uninterrupted, while critical mistakes (losing ≥ 2 pawns or missing a forced mate) prompt you to **Play anyway** or **Choose another move**. Session **Hint history** tracks messages for the active game and resets on a new game (no hint data is stored in the database).
- **Authentication & Move Logging:** Register, log in, or reset your password via security questions. Logged-in sessions automatically record games and SAN/FEN move histories to PostgreSQL.
- **Move Pattern Analysis (`My Patterns`):** Analyzes up to your 100 most recent saved games—grouping common openings, counting checks and captures, and scanning up to 500 recent positions for forks and pins.

---

## Tech Stack

- **Frontend:** Vue 3 (`<script setup>`), Vite, Stockfish engine
- **Backend:** Node.js, Express, `bcrypt`, `pg`
- **Database:** PostgreSQL (Neon)

---

## Project Structure

```text
├── src/                  # Vue 3 + Vite frontend
├── backend/              # Express API & database connection
│   ├── server.js         # API routes & authentication
│   ├── db.js             # PostgreSQL connection pool
│   └── package.json      # Backend dependencies
└── package.json          # Frontend dependencies
