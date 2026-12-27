# Krikbuzz Live

A real-time cricket match centre for live scoring, ball replay, predictions, fan chat, and match-grounded AI.

## Workspace

- `frontend/` — React, Vite, Tailwind CSS, Axios, and Lucide React.
- `backend/` — Node.js, Express, Mongoose, JWT authentication, and `ws`.
- `docs/` — architecture decisions and the phased delivery plan.

## Local setup

Requires Node.js 22 or newer and npm workspaces support.

```sh
npm install
npm run dev:backend
npm run dev:frontend
```

Each development server runs in its own terminal. Environment variables and service setup will be documented in `.env.example` files as their owning modules are implemented. No secrets belong in source control.

## Delivery status

Phase 1 (architecture and project setup) is in progress. See [the implementation plan](docs/implementation-plan.md) and [architecture](docs/architecture.md).

The hackathon specification referenced for exact endpoint payloads was not present in the initial workspace. Its request and response examples are needed before API implementation so the contract is followed exactly.
