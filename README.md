# Krikbuzz Live

A real-time cricket match centre for live scoring, ball replay, predictions, fan chat, and match-grounded AI.

## Workspace

- `client/` — React, Vite, Tailwind CSS, Axios, and Lucide React.
- `server/` — Node.js, Express, Mongoose, JWT authentication, and `ws`.
- `docs/` — architecture decisions and the phased delivery plan.
- [Deployment guide](docs/deployment.md) — Vercel frontend, Railway API, environment setup, and deployed smoke check.

## Local setup

Requires Node.js 22 or newer and npm workspaces support. Configure `GEMINI_API_KEY` in `server/.env` to enable chat moderation and natural-language Ask the Match answers. Commentary remains available with grounded deterministic lines if Gemini is unavailable.

```sh
npm install
npm run dev:server
npm run dev:client
```

Each development server runs in its own terminal. Copy `server/.env.example` to `server/.env` and configure MongoDB and JWT values before starting the API. `client/.env.example` shows the optional API URL override. No secrets belong in source control.

## Delivery status

Phases 1–8 are implemented. Phase 9 deployment configuration and smoke checks are prepared; live deployment verification needs the project’s Vercel, Railway, and MongoDB Atlas accounts. See [the implementation plan](docs/implementation-plan.md), [architecture](docs/architecture.md), and [deployment guide](docs/deployment.md).

## Hackathon hosting

The frontend deploys on Vercel and the Node.js API deploys on Railway using the repository-root `railway.json`. Railway injects `PORT`; the server binds to `0.0.0.0` and exposes `/api/health` for deployment checks. Configure Railway's required environment variables and set Vercel's `VITE_API_URL` to the Railway API URL. See the [deployment guide](docs/deployment.md) for exact values and a smoke check.
