# Superstar Broadcast Hub

Full-stack live broadcasting, real urban/culture RSS podcast channels, polls/Q&A, Firebase-backed creator profiles, and a Main Admin Bot supervising the 3-tier AI Bot Orchestrator—built with React 19, Vite, Express 5, and Socket.IO.

## Quick Start

1. Copy `.env.example` to `.env` (non-secret defaults are prefilled; add optional `GEMINI_API_KEY` for free-tier `gemini-4-hydrogen` hybrid bot replies).
2. Install dependencies: `npm install`
3. Run development server: `npm run dev` (http://localhost:3000)

## Scripts

- `npm run dev` — Start Express + Socket.IO + Vite middleware on port 3000
- `npm run lint` — TypeScript check (`tsc --noEmit`)
- `npm test` — Run unit tests (`tsx --test tests/*.test.ts`)
- `npm run build` — Build frontend and bundle server (`dist/server.cjs`)
- `npm start` — Run production bundle

## Main Admin Bot & Orchestrator

- **Main Admin (`npc_admin`)** — Supervises the three bot tiers and runs automated error correction (prunes expired mutes/slow-modes, clears orphaned room configs, and resets backoff circuit breakers). Configurable via `MAIN_ADMIN_BOT_NAME`.
- **Host Companion (`npc_user`)** — Welcomes newcomers, responds gently in quiet chat, and highlights polls.
- **Room Moderator (`npc_mod`)** — Runs deterministic flood, duplicate, and blocklist checks first; applies warnings, slow-mode, and temporary mutes; escalates severe issues and `@mod` pings to human admins.
- **Studio Guide (`npc_ux`)** — Sends private inline tip cards on abandoned setup, rage-clicks, or help queries and logs structured UX friction events.

Main Channel (`main-stage`) starts enabled by default; all other rooms stay disabled until toggled in **Admin Operations Console → Bot Orchestrator**. Every bot carries a minimal `Bot` label and `isBot: true` flag so bot activity is excluded from real-user analytics.

## Featured Live Podcast Channels

Powered by real public RSS feeds (no mock data): The Breakfast Club, Club Shay Shay, Drink Champs, Squirrel Friends (Official RuPaul's Drag Race Podcast), The 85 South Show, and Earn Your Leisure. Users can also search and add additional live RSS shows via the Podcast Channels view.
