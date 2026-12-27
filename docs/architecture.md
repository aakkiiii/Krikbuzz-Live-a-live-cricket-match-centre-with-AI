# Architecture

## System shape

```text
React + Vite client (`frontend/`)
  ├─ REST: authentication, match snapshots/history, predictions, chat, Ask the Match
  └─ WebSocket: live ball, commentary, chat, prediction, and leaderboard events
                 │
Node.js + Express + ws server (`backend/`, workspace `@krikbuzz/server`)
  ├─ Routes and request validation
  ├─ Domain services (scoring, replay, predictions, chat, AI)
  ├─ Demo simulator
  └─ Mongoose models and MongoDB Atlas
```

The frontend and backend remain separate npm workspaces and deploy independently to Vercel and Render. MongoDB Atlas is the durable source of truth. The WebSocket channel carries updates; it does not replace persisted history or authenticated HTTP commands.

## Backend module boundaries

- `config/`: environment parsing and database connection.
- `models/`: users, matches, balls, predictions, and chat messages.
- `middleware/`: authentication, role checks, validation, and error handling.
- `routes/`: the required REST contract.
- `services/`: scoring, ball persistence/replay, prediction settlement, chat moderation, and grounded match Q&A.
- `services/simulator.js`: the indefinite demo match producer and lease owner.
- `websocket/hub.js`: connection lifecycle, ordered replay, and event broadcast.
- `services/`: simulator, scoring, predictions, chat moderation, and grounded match Q&A.

## Data and event invariants

1. `demo` is the canonical demo match identifier.
2. Each match owns an increasing ball sequence. A ball is committed before it is broadcast.
3. On connect or reconnect, the server replays stored balls with sequence greater than `since`, in ascending order, before sending later live events on that connection.
4. Score state is derived from persisted balls in the active demo cycle and innings. Legal deliveries alone advance the legal-ball count; wides and no-balls do not. Run rate uses total runs divided by legal overs.
5. Gemini calls run outside the critical ball persistence/broadcast path. Commentary is an asynchronous enrichment event.
6. AI answers use retrieved match records only and state when the stored data cannot answer a question.
7. Server-side authorization is authoritative for admin operations, prediction ownership, and chat rate limits.
8. Ball sequence values are allocated with an atomic match document increment. Ball history is queried by `seq` and sorted ascending; sequence gaps after a failed insert are valid and never reused.
9. The simulator holds a renewable database lease for the demo match. It changes innings and cycles at completion while preserving `lastBallSeq` across cycles and process restarts.
10. Chat consumes a MongoDB-backed per-user quota before Gemini moderation. Only approved messages are persisted and broadcast; moderation failures fail closed.

## HTTP contract inventory

| Method | Path | Responsibility |
| --- | --- | --- |
| GET | `/api/health` | Service readiness |
| POST | `/api/auth/signup` | Create fan account |
| POST | `/api/auth/login` | Authenticate and issue JWT |
| GET | `/api/matches` | List match summaries |
| GET | `/api/matches/:id/balls?since=<seq>` | Read ordered ball history after a sequence |
| POST | `/api/matches/:id/predictions` | Submit one over prediction |
| GET | `/api/matches/:id/leaderboard` | Read standings |
| POST | `/api/matches/:id/chat` | Submit a moderated chat message |
| POST | `/api/matches/:id/ask` | Ask a question grounded in stored match data |
| POST | `/api/matches/:id/simulate` | Admin-only simulator control |

WebSocket endpoint: `/ws?matchId=demo&since=0`.

WebSocket clients enter replay mode before the ball history query starts. New ball events are buffered during replay, then emitted in sequence order after stored balls; this prevents a reconnect gap between history retrieval and live subscription.

Authentication payloads are `{ email, password, name }` for signup and `{ email, password }` for login. Both successful calls return `{ token, user }`; clients send `Authorization: Bearer <token>` for protected operations. Public signup always assigns the `fan` role.

The remaining payload shapes are `{ innings, over, bucket }` for predictions (`bucket` is `0-5`, `6-10`, or `11+`), `{ text }` for chat, and `{ question }` for Ask the Match. Ask responses use `{ answer }`. Ball history uses `{ balls }`; health returns `{ status: "ok" }`. WebSocket ball events use `{ type: "ball", seq, ... }` with increasing integer sequence values.
