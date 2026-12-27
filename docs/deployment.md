# Deployment

## Vercel frontend

1. Connect the GitHub repository to Vercel and keep the project root at the repository root. `vercel.json` runs the client workspace build, publishes `client/dist`, and routes SPA paths to `/index.html`.
2. Set `VITE_API_URL=https://<your-service>.up.railway.app/api` for Production (and Preview if needed), then deploy. Vite embeds this value in the build.
3. The client derives `wss://<your-service>.up.railway.app/ws` from the HTTPS API URL for live WebSocket updates.

## Railway backend

Create a Railway service from this repository, use the repository root as its source directory, and deploy `master`. The root `railway.json` configures `npm ci`, `npm --workspace server start`, the `/api/health` health check, and restart on failure (up to five retries). Railway supplies `PORT`; the server listens on that port and on `0.0.0.0`.

Set these variables in the Railway service:

- `NODE_ENV=production`
- `MONGODB_URI`: MongoDB Atlas connection string for an app database user with read/write access. URL encode special characters in the password.
- `JWT_SECRET`: a private random value with at least 32 characters; keep it stable across deploys so existing sessions remain valid.
- `FRONTEND_ORIGIN`: exact Vercel origin, such as `https://krikbuzz-live.vercel.app` (scheme and host only, no path or trailing slash).
- `GEMINI_API_KEY`: Google Gemini API key for AI moderation and Ask the Match. Commentary has a grounded fallback if it is absent.
- `GEMINI_MODEL=gemini-3.5-flash-lite`

Railway supplies `PORT` automatically. `GEMINI_API_URI` is optional and should be omitted unless a Gemini base-URL override is needed. Keep secrets in Railway variables, never in Git or Vercel client variables.

## Deployment smoke check

After Railway and Vercel deploy, run this from the repository root (replace `<service>` with the Railway public service name):

```sh
SMOKE_API_URL=https://<service>.up.railway.app/api node scripts/deployment-smoke.mjs
```

It checks health, demo match visibility, ordered REST replay, auth rejection without a bearer token, and receipt of the next increasing WebSocket ball. To also check a real login, set `SMOKE_EMAIL` and `SMOKE_PASSWORD` for an existing fan account. The script does not create accounts or write chat messages.

Run `npm test` and `npm run build` before deployment. The smoke check requires deployed services and is not part of the local test suite.
