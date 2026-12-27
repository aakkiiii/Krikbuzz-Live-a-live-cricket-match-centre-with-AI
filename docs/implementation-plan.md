# Implementation plan

## Phase 1 — Architecture and project setup (complete)

- Inspect the workspace and preserve existing code where present.
- Establish separate `client/` and `server/` npm workspaces matching the requested repository layout.
- Record architecture boundaries, data invariants, endpoint inventory, and delivery phases.
- Add minimal app entry points and shared repository hygiene.
- Review the resulting tree and Git state; do not begin feature modules.

## Phase 2 — Database and authentication (complete)

- Define environment validation and MongoDB connection lifecycle.
- Add Mongoose user model, fan/admin roles, password hashing, JWT issuance, and auth middleware.
- Implement signup and login with validation and consistent error responses.
- Add focused auth tests for the supplied request/response contract.

### Phase 2 progress

- Added environment parsing, MongoDB connection lifecycle, and the Mongoose user model.
- Added health, signup, and login endpoints using the supplied contract.
- Signup is fan-only; admin roles are reserved for trusted provisioning.
- Added request validation, bcrypt password hashing, JWT issuance, and error handling.
- Supertest coverage currently passes for health, signup, duplicate/invalid signup, and login.

## Phase 3 — Match API and ball simulator (complete)

- Define match and ball persistence, including atomic increasing sequence allocation.
- Implement match listing and ordered ball-history reads.
- Implement a demo simulator that creates persisted balls at intervals no longer than three seconds.
- Calculate legal balls, runs, wickets, overs, and run rate from delivery data.

### Phase 3 progress

- Added the demo match and ball models with a unique `(matchId, seq)` index.
- Added match listing, sequence-based ball replay, and admin-only simulator control.
- Added atomic per-match sequence allocation and persistence-before-event semantics.
- Added an automatic indefinitely running demo simulator with a 2 second target tick cadence.
- Added a renewable MongoDB lease, sequence continuity through process restarts, two innings per cycle, and fresh cycles after match completion.
- Added tests for scoreboard math, API replay ordering, role enforcement, sequence allocation, and simulator persistence.

## Phase 4 — WebSocket and replay (complete)

- Add the `ws` server at `/ws` and match-scoped subscriptions.
- Replay `seq > since` in ascending order before live delivery.
- Broadcast only after persistence and cover reconnect/replay ordering with integration tests.

### Phase 4 progress

- Added a `/ws` upgrade handler with match and sequence validation.
- Added ordered history replay followed by buffered live delivery.
- Added real WebSocket integration tests for replay/live ordering, reconnect catch-up, and match isolation.
- Added a 50-client integration test verifying every client receives every generated ball in ascending order, with duplicate sequences ignored.

## Phase 5 — Frontend live match interface (complete)

- Build responsive match centre, scoreboard, and ball feed.
- Add connection/reconnection state and REST history catch-up.
- Provide loading, error, and empty states.

### Phase 5 progress

- Built an animated, responsive match centre with live scoreboard, ball feed, and data-derived match pulse.
- Added WebSocket subscription, missed-ball replay, duplicate-sequence merging, reconnect backoff, and cycle/innings refresh.
- Added loading skeletons, offline retry, empty-match state, and reduced-motion support.
- Verified the desktop and 390px mobile layouts against a temporary mock feed; mobile showed no horizontal overflow or console errors.
- Client scoreboard unit tests and all server tests pass.

## Phase 6 — Predictions and leaderboard (complete)

- Add three run buckets, one prediction per user per over, and lock at over start.
- Score exact predictions at 10 points, adjacent at 3, and other predictions at 0.
- Publish leaderboard updates and build the corresponding UI.

### Phase 6 progress

- Added persistent prediction records with unique per-user, per-over indexes.
- Added authenticated bucket submissions, current-innings validation, first-ball locking, and race-safe duplicate handling.
- Settled completed overs at 10/3/0 points and added a MongoDB aggregation-backed leaderboard.
- Broadcast leaderboard changes after over settlement and buffered them behind ball replay for reconnecting clients.
- Added fan sign-in/signup UI, prediction card, leaderboard, and client API wiring.
- Server tests, client tests, and the production build pass; the prediction flow was exercised in the browser against a local mock API.

## Phase 7 — Fan chat and AI moderation (complete)

- Enforce five messages per user per ten-second window on the server.
- Moderate before persistence/broadcast; abusive messages return HTTP 422.
- Add realtime chat UI and error handling.

### Phase 7 progress

- Added persistent chat messages and the authenticated `POST /api/matches/:id/chat` route.
- Enforced a MongoDB-backed limit of five sends per user per ten-second window.
- Added Gemini moderation using `GEMINI_API_KEY` and `GEMINI_MODEL`; abusive text returns 422 and moderation outages fail closed.
- Persisted approved messages before broadcasting `type: "chat"` over WebSocket.
- Added fan chat UI, sign-in gating, moderation feedback, and rate-limit feedback.
- Added API, moderation adapter, rate-limit, and 50-client realtime tests; all suites and the production build pass.

## Phase 8 — AI commentary and Ask the Match

- Completed: Generate commentary asynchronously so Gemini latency cannot delay ball broadcasts; persist and broadcast the result separately from the ball event.
- Completed: Aggregate top scorer, wickets, run rate, last-over runs, and top wicket-taker from MongoDB before calling Gemini for wording.
- Completed: Give Gemini only retrieved facts, validate numeric claims, report insufficient match data, and decline unrelated questions without inventing statistics.
- Completed: Add AI loading and failure states in the client, with grounded fallback commentary when Gemini is unavailable.
- Verified: Server AI tests cover aggregation, grounding, fallback behavior, endpoint validation, and non-blocking commentary. WebSocket coverage includes 50 clients receiving replay, balls, leaderboard, chat, and commentary in order.

## Phase 9 — Integration tests and deployment

- Run API, WebSocket replay, scoring, prediction, chat, and AI-grounding integration coverage.
- Configure Vercel, Render, and MongoDB Atlas deployment settings and document required secrets.
- Verify deployed health, authentication, replay, and realtime flows.

### Phase 9 progress

- Added Vercel SPA build/routing configuration and a one-instance, always-on Render Blueprint with a health check and secret placeholders.
- Added a deployment guide covering environment variables, Atlas connectivity, and a smoke script for health, match listing, replay, authentication, and WebSocket delivery.
- The full local integration suite and production build pass. Live deployment verification remains pending because this workspace has no configured Vercel, Render, or Atlas deployment credentials.
