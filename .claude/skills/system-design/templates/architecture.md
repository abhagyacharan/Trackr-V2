# <App name>: architecture

> **Status:** draft <date> | approved <date>. Depth: <sketch | MVP | launch-ready>. Changing a contract here is a decision (log it in `docs/decisions.md`).

## System

```mermaid
flowchart LR
  U[Phone PWA / browser] -->|HTTPS| E[Edge: Cloudflare]
  E --> A[App server]
  A -->|SQL| D[(Postgres)]
  A --> X[Outside service]
  X -.->|signed webhook| A
  J[Scheduled job] -.-> A
```

## Data model

```mermaid
erDiagram
  USER ||--o{ THING : owns
  THING {
    uuid id
    uuid user_id
    text name
    timestamptz created_at
  }
```

| Table | Owner | Unique | Deleted with account | Exported | Notes |
|---|---|---|---|---|---|
| <thing> | user_id | (user_id, name) | yes | yes | <money in minor units, floating dates> |

## Contracts

### Routes

| Route | Screen ids | Signed in | Notes |
|---|---|---|---|
| `/` | 1a | yes | |

### Actions and endpoints

| Name | Input | Output | Caller | Limit |
|---|---|---|---|---|
| `createThing` | `{ name: string(1..80) }` | `{ ok, data: Thing } \| { ok: false, error }` | signed-in owner | 60/min |

### Webhooks and jobs

| Name | Trigger | Payload | Idempotency |
|---|---|---|---|
| | | | |

## Integrations

| Service | Used for | Auth and scopes | Limits | When it is down | Access rules **(check)** | Spike |
|---|---|---|---|---|---|---|
| | | | | | | |

## Limits and abuse (launch-ready only)

<Per-user limits, abuse cases and their guard, cost per active user, data retention.>
