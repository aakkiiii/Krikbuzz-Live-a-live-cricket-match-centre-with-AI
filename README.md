# Krikbuzz Live

A real-time cricket match centre for live scoring, ball replay, predictions, fan chat, and match-grounded AI.

## Workspace

- `client/` — React, Vite, Tailwind CSS, Axios, and Lucide React.
- `server/` — Node.js, Express, Mongoose, JWT authentication, and `ws`.
- `docs/` — architecture decisions and the phased delivery plan.
- [Deployment guide](docs/deployment.md) — Vercel and Render setup plus a deployed smoke check.

## Local setup

Requires Node.js 22 or newer and npm workspaces support. Configure `GEMINI_API_KEY` in `server/.env` to enable chat moderation and natural-language Ask the Match answers. Commentary remains available with grounded deterministic lines if Gemini is unavailable.

```sh
npm install
npm run dev:server
npm run dev:client
```

Each development server runs in its own terminal. Copy `server/.env.example` to `server/.env` and configure MongoDB and JWT values before starting the API. `client/.env.example` shows the optional API URL override. No secrets belong in source control.

## Delivery status

Phases 1–8 are implemented. Phase 9 deployment configuration and smoke checks are prepared; live deployment verification needs the project’s Vercel, Render, and MongoDB Atlas accounts. See [the implementation plan](docs/implementation-plan.md), [architecture](docs/architecture.md), and [deployment guide](docs/deployment.md).
