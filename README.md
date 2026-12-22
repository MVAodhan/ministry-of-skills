# Ministry of Unbans

An absurdly over-engineered, **12-primitive Inngest** community moderation pipeline — visualized live in **React Flow**, protected by **Clerk** & **Upstash Redis**, and judged by an **OpenRouter** Head Mod via **TanStack AI**.

Submit a Twitch chat unban appeal (or try one of the 3 built-in presets) and watch it march through **14 live stages** — anti-spam debounce, VIP priority bypass, mod review batching, parallel deterministic checks, fail-fast auto-deny, a 15-second chat cool-down with abort, human mod sign-off, an LLM Head Mod radar evaluation, and an official SHA-256 **UNBANNED** or **STAY BANNED** decree.

---

## Architecture

```mermaid
graph TD
    A[Clerk Sign-In + Upstash 3/min Rate Limit] --> B[appeal/vet.requested]
    B --> C[appealIntake: Debounce 5s + Priority]
    C -->|VIP Priority| E[appeal/review.execute]
    C -->|Standard| D[appealBatchWrapper: Batch max 3 / 20s]
    D -->|Fan-out Batch| E
    E --> F[vetAppeal: Concurrency 1/user + Priority + CancelOn + RateLimit]
    F -->|step.invoke| G[appealReview: Throttle 5/1m]
    G -->|Promise.all Fan-out| H[Effort · Safety · Accountability Checks]
    H --> F
    F -->|Critical or >=2 High Flags| I[Fail Fast -> STAY BANNED]
    F -->|Passed Screen| J[Sleep 15s: Chat Cool-Down]
    J -->|appeal.abort| K[Withdrawn Mid-Sleep]
    J --> L[Wait for Event: Human Mod Sign-Off 2m]
    L --> M[Agent Evals: TanStack AI + OpenRouter]
    M --> N[Official SHA-256 Mod Decree]
```

---

## The 12 Inngest Primitives

Every single primitive is live and observable in the Inngest dashboard and on the `/runs/$runId` React Flow canvas. See [`docs/PRIMITIVES.md`](docs/PRIMITIVES.md) for a step-by-step guide to when each one is triggered.

| # | Primitive | How it's used |
| --- | --- | --- |
| 1 | **Durable Steps** | `step.run` wraps intake, checks, Head Mod eval, and SHA-256 decree stamping with live audit logs. |
| 2 | **Fail Fast** | Auto-denies scam links, ban-evasion threats, hostility, zero-effort appeals (`<20` chars), or `2+` high-severity excuses immediately (`STAY_BANNED`). |
| 3 | **Invoke** | `vetAppeal` invokes the `appealReview` Mod Sub-Committee sub-workflow via `step.invoke`. |
| 4 | **Wait for Event** | Pauses at Stage 12 (`appeal.mod_decision`, 2m timeout) until a moderator clicks **Approve Unban** or **Deny Appeal**. |
| 5 | **Sleep & Cancel** | Mandatory 15s **Chat Cool-Down** (`step.sleep`); `cancelOn: appeal.abort` cancels the run mid-sleep if withdrawn. |
| 6 | **Concurrency Keys** | `concurrency: { limit: 1, key: 'event.data.username' }` executes one step at a time per viewer. Sleeping and waiting runs do not hold the slot. |
| 7 | **Throttling** | `throttle: { limit: 5, period: '1m' }` smooths Mod Sub-Committee invocations. |
| 8 | **Debounce** | `debounce: { period: '5s', key: 'event.data.username' }` collapses frantic double-clicks into the latest appeal. |
| 9 | **Fan-out** | `Promise.all` runs `check-effort`, `check-safety`, and `check-accountability` concurrently. |
| 10 | **Priority** | Checking **VIP / Mistaken Ban Priority** bypasses the 20s batch queue and applies an Inngest `+120` priority boost. |
| 11 | **Batching** | `batchEvents: { maxSize: 3, timeout: '20s', key: '"mod-review-window"' }` collects standard appeals into a single mod batch. |
| 12 | **Agent Evals** | `evaluateAppealWithMeta` uses `@tanstack/ai` + `@tanstack/ai-openrouter` (`cloudflare/clef-2` primary + 3 fallback models, Zod validation, and deterministic rule-based fallback) on sanitized check JSON only. |

---

## Tech Stack

- **Framework:** TanStack Start (React 19, TanStack Router, TanStack Query) on Vercel
- **Workflows:** Inngest TS SDK v4 (`inngest`)
- **Visualization:** `@xyflow/react` (14-node live canvas + payload drawer) & `recharts` (5-axis Head Mod radar chart)
- **AI Evaluation:** `@tanstack/ai` + `@tanstack/ai-openrouter`
- **Auth & Rate Limiting:** Clerk (`@clerk/tanstack-react-start`) + Upstash Redis (`@upstash/ratelimit`, 3 requests/min sliding window; no database)

---

## Environment Variables

Copy `.env.example` to `.env.local` and fill in:

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | Yes | Clerk browser/server publishable key |
| `CLERK_SECRET_KEY` | Yes | Clerk server secret key |
| `UPSTASH_REDIS_REST_URL` | Yes | Upstash Redis REST URL (rate-limit counters only) |
| `UPSTASH_REDIS_REST_TOKEN` | Yes | Upstash Redis REST token |
| `OPENROUTER_API_KEY` | Optional* | OpenRouter API key (*falls back deterministically if unset) |
| `INNGEST_EVENT_KEY` | Prod | Inngest Cloud event key |
| `INNGEST_SIGNING_KEY` | Prod | Inngest Cloud signing key |
| `INNGEST_DEV` | Local dev | Set to `1` to use the local Inngest Dev Server |

---

## Local Development

Run the app and the Inngest Dev Server in two terminals:

```sh
pnpm install
INNGEST_DEV=1 pnpm dev
```

```sh
npx inngest-cli@latest dev -u http://localhost:3000/api/inngest
```

- App: `http://localhost:3000`
- Inngest Dev Server: `http://localhost:8288`

---

## 60-Second Demo Script

1. **Sign in** with Clerk on `/` (unauthenticated calls return `401`; a 4th submission within 1 minute returns `429`).
2. Click **The sincere apology** → **Watch it live** (`/runs/$runId`).
   - Watch Stages `#01 → #11` animate live in React Flow.
   - Wait 15s through the **Chat Cool-Down** (or test **Withdraw Appeal** to cancel mid-sleep).
   - At Stage `#12`, read the viewer's appeal and click **Approve Unban** → watch the OpenRouter Head Mod Judge populate the 5-axis Radar Chart and stamp **UNBANNED — WELCOME BACK TO CHAT**.
3. Return to `/` and click **“My little brother did it”** → **Watch it live** to see **Fail Fast** short-circuit at Stage `#10` with the exact red-flag reason and a red **STAY BANNED** decree.
4. Click **The patient lurker** (no priority) to see the appeal enter the 20s Mod Review Batch Window.
