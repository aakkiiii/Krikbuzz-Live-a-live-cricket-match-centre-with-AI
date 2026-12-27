# Krikbuzz Live

A real-time cricket match centre for live scoring, ball replay, predictions, fan chat, and match-grounded AI.

## Workspace

- `frontend/` — React, Vite, Tailwind CSS, Axios, and Lucide React.
- `backend/` — Node.js, Express, Mongoose, JWT authentication, and `ws` (`@krikbuzz/server`).
- `docs/` — architecture decisions and the phased delivery plan.
- [Deployment guide](docs/deployment.md) — Vercel frontend, Render API, environment setup, and deployed smoke check.

## Local setup

Requires Node.js 22 or newer and npm workspaces support. Copy `backend/.env.example` to `backend/.env` and configure MongoDB and JWT values. `GEMINI_API_KEY` enables chat moderation and natural-language Ask the Match answers; commentary has a grounded deterministic fallback.

```sh
npm ci
npm run dev
```

The root `dev` script starts both workspaces. `npm run dev:backend` and `npm run dev:frontend` start either one independently. `frontend/.env.example` shows the optional API URL override. No secrets belong in source control.

Root scripts include `npm run build`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run start:backend`, and `npm run start:frontend`.

## Delivery status

Phases 1–8 are implemented. Phase 9 deployment configuration and smoke checks are prepared; live deployment verification needs the project’s Vercel, Render, and MongoDB Atlas accounts. See [the implementation plan](docs/implementation-plan.md), [architecture](docs/architecture.md), and [deployment guide](docs/deployment.md).

## Hackathon hosting

The frontend deploys on Vercel and the Node.js API deploys on Render using the repository-root `render.yaml`. Render injects `PORT`; the server binds to `0.0.0.0` and exposes `/api/health` for deployment checks. Configure the Render environment variables and set Vercel's `VITE_API_URL` to the Render API URL. See the [deployment guide](docs/deployment.md) for exact values and a smoke check.
