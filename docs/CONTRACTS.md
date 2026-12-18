# Contracts — Ministry of Skill

**Version 3** · Phase 0 (2026-12-18)

Cross-phase shapes live in `src/contracts/*`. **If this doc and the code disagree, the code wins** — fix this doc in the same session. Bump the version and list the affected phases whenever a shape changes (PLAN.md, Session Continuity Protocol).

---

## 1. Environment variables

Local dev: `.env.local` (gitignored). Template: `.env.example`. Production: Vercel project settings.

| Variable | Read by | Notes |
| --- | --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | browser + server | PLAN.md §0 calls this `CLERK_PUBLISHABLE_KEY`. The Clerk TanStack Start SDK needs the `VITE_` prefix for the key to reach the browser bundle, so the prefixed name is the contract. |
| `CLERK_SECRET_KEY` | server only | Never `VITE_`-prefixed. |
| `INNGEST_EVENT_KEY` | server | Used by the SDK when sending events. |
| `INNGEST_SIGNING_KEY` | server | Verifies Inngest → app requests. |
| `INNGEST_DEV` | local dev only | `1` = talk to the local Inngest Dev Server (no keys needed). Unset in production. |
| `SPRITE_AUTH_TOKEN` | server | Bearer token for the Sprite service (see §4.2). |
| `OPENROUTER_API_KEY` | server | Phase 5 (agent evals). |
| `UPSTASH_REDIS_REST_URL` | server | Phase 1 (rate limiting). |
| `UPSTASH_REDIS_REST_TOKEN` | server | Phase 1 (rate limiting). |

`SPRITE_BASE_URL` is **not** in the env contract: it was removed from `.env.example` and `.env.local` on 2026-12-18. PLAN.md §0 still lists it — see §4.1 for what Phase 2 owes instead.

Standing rules from PLAN.md §0: Upstash holds rate-limit counters only; no repo content is persisted anywhere.

---

## 2. TypeScript contracts (`src/contracts/*`)

| File | Exports |
| --- | --- |
| `vet.ts` | `VetRequest`, `PrimitiveStatus`, `PrimitiveState` |
| `scan.ts` | `ScanType`, `Severity`, `Finding`, `ScanResult`, `FileNode`, `SpriteInspectResponse` |
| `eval.ts` | `Verdict`, `EvalVerdict`, `Certificate` |
| `sprite.ts` | Wire types for the five Sprite endpoints (§4) |
| `index.ts` | Barrel re-export of all of the above |

```ts
// vet.ts
interface VetRequest { runId: string; repoUrl: string; priority: boolean; userId: string }
type PrimitiveStatus = 'idle' | 'running' | 'sleeping' | 'waiting' | 'failed' | 'completed'
interface PrimitiveState { id: string; status: PrimitiveStatus; payload?: unknown }

// scan.ts
type ScanType = 'secrets' | 'deps' | 'injection'
type Severity = 'low' | 'medium' | 'high' | 'critical'
interface Finding {
  id: string; scanType: ScanType; rule: string; file: string
  line?: number; message: string; severity: Severity; evidence?: string
}
interface ScanResult { secrets: Finding[]; deps: Finding[]; injection: Finding[] }
interface FileNode {
  path: string; name: string; type: 'file' | 'dir'
  size?: number; children?: FileNode[]; risk?: Severity
}
interface SpriteInspectResponse { tree: FileNode[]; scan: ScanResult }

// eval.ts
type Verdict = 'APPROVED' | 'QUARANTINED'
interface EvalVerdict {
  safety_score: number; injection_risk: number; network_risk: number
  dependency_risk: number; clarity_score: number
  summary: string; verdict: Verdict; reasoning: string
}
interface Certificate { hash: string; timestamp: string; verdict: Verdict }
```

### Rules that bind these shapes

1. **Prompt injection (PLAN.md §0, hard requirement).** No raw `SKILL.md` content may appear in a `Finding`, a `PrimitiveState.payload`, or anything else that can reach the LLM or the client. `Finding.message` is a description; `Finding.evidence` is a redacted excerpt capped at 120 characters, and for `injection` findings it is the matched pattern name — never surrounding file text. Omit `evidence` rather than leak content.
2. **Score semantics.** All `EvalVerdict` scores are integers 0–100. `safety_score` and `clarity_score` are "higher is better"; `injection_risk`, `network_risk` and `dependency_risk` are "higher is worse". Phase 5 confirms; Phase 6 plots these five axes on the radar chart.
3. **`FileNode.risk`** is the highest severity among findings in that file, and is omitted when the file has no findings (Phase 6.2 per-file badges).
4. **`Certificate.hash`** is sha256 of the scan JSON plus the verdict; `timestamp` is ISO 8601 (PLAN.md Phase 5).
5. **`SpriteInspectResponse` is composed, not a wire type.** It is what the `spriteInspection` sub-workflow returns after calling `/inspect` and `/scan`. The per-endpoint wire shapes are in `sprite.ts`.

---

## 3. Inngest

- **App id:** `ministry-of-skills` (`src/inngest/client.ts`). Do not change it — it is how Inngest identifies the app when syncing.
- **Serve endpoint:** `/api/inngest` (`src/routes/api/inngest.ts`).
  - `GET` — introspection. Returns 200 in dev mode. In cloud mode an unsigned `GET` returns 401 by design (signature verification); Inngest's own sync and execution requests are signed.
  - `PUT` — app sync / function registration.
  - `POST` — function execution callbacks.
- **Function registry:** `src/inngest/functions/index.ts`. Every function must be exported from here to be registered. Phase 0 registers one placeholder (`phase0Ping`, in `ping.ts`) because the Inngest Dev Server refuses to sync an app with zero functions; Phase 3 deletes it.
- **Event names** (PLAN.md Phases 3–4; payload typing lands with those phases):
  - `skill/vet.requested` — trigger, data is a `VetRequest`.
  - `vetting.second_opinion` — unblocks the wait-for-event step.
  - `vetting.abort` — cancels a run mid-sleep.
  - `ministry/ping` — **Phase 0 placeholder only.** Triggers `phase0Ping`; nothing sends it unless you do, from the dev server UI. Remove with the placeholder in Phase 3.
- **v4 API shape:** `inngest.createFunction(options, handler)` — triggers live inside the options object (`triggers: { event: 'name' }` or `{ cron: '...' }`, single or array). The v3 three-argument form `createFunction(options, trigger, handler)` no longer typechecks on `inngest@4.28.0`, so PLAN.md's Phase 3/4 snippets need adjusting. Flow-control options (`concurrency`, `throttle`, `debounce`, `batchEvents`, `rateLimit`, `cancelOn`, `priority`) are still part of the options object.
- **Local dev:** `INNGEST_DEV=1 pnpm dev` plus `npx inngest-cli@latest dev`.

---

## 4. Sprite HTTP contract

Phase 2 implements this inside the Sprite; Phase 3 consumes it from `spriteInspection`. How the workflow addresses the service is still open — see §4.1.

**Auth:** every request carries `Authorization: Bearer ${SPRITE_AUTH_TOKEN}`. Missing or invalid token → `401`.

| Method + path | Request body | Response | Owner notes |
| --- | --- | --- | --- |
| `GET /health` | — | `200` | Used to confirm wake-from-sleep. Body is ignored by callers. |
| `POST /checkpoint` | none | `{ checkpointId: string }` | Snapshot of the sandbox working tree. |
| `POST /inspect` | `{ repoUrl: string }` | `{ tree: FileNode[] }` | `git clone --depth 1` into a temp dir, then list files. No install, no build. |
| `POST /scan` | `{ scanType: "secrets" \| "deps" \| "injection" }` | `Finding[]` (bare JSON array) | One scan type per call; regex secret patterns, `package.json`/`requirements` parse, heuristic injection scan. |
| `POST /rollback` | `{ checkpointId: string }` | `{ checkpointId: string; restored: boolean }` | Restore the snapshot from `/checkpoint`. Response shape is **proposed** in Phase 0 — Phase 2 confirms or bumps it. |

**Errors:** any non-2xx responds with `{ error: string }` (`SpriteErrorResponse`).

**Constraints:** static scans only — no `npm install`, no builds. The service must never return raw `SKILL.md` content (see §2 rule 1).

### 4.1 How the workflow reaches the Sprite (no `SPRITE_BASE_URL`)

`SPRITE_BASE_URL` was dropped from both env files on 2026-12-18, so it is not part of the contract. PLAN.md Phases 2–3 still assume the workflow calls a service at such a URL, so Phase 2 owes one of these and records the choice here:

1. **Resolve the address at runtime.** Deploy the service in the Sprite and have the workflow resolve that sprite's service URL at call time (from the sprite's assigned URL / SDK metadata) or keep it as a code constant. No env var; the HTTP contract above is unchanged.
2. **Drop the in-sprite HTTP service.** Drive the sandbox directly from the workflow with `@fly/sprites` (`sprite.exec`, filesystem, checkpoints). This removes the need for a base URL *and* makes `SPRITE_AUTH_TOKEN` redundant, but replaces this HTTP contract with SDK calls — bump this doc and `src/contracts/sprite.ts` if you take this route.

The SDK's own default (`https://api.sprites.dev`) is the Sprites **control-plane API** — create/list sprites, exec, filesystem, checkpoints — not the in-sprite service, so it is not a substitute for a service URL on its own.

Until Phase 2 decides, nothing in Phase 0 or Phase 1 depends on this.

### 4.2 Open question for Phase 2 (auth mode)

The Sprites SDK models per-sprite URL settings with `auth: 'sprite' | 'public'` and `privateAccess: 'admins' | 'org_users'`. If the sprite URL uses Sprites' own authentication, a custom `SPRITE_AUTH_TOKEN` bearer check may be redundant or may conflict. Phase 2 decides whether to run the URL as `public` + app-level bearer token (what PLAN.md Phase 2 describes) or to use Sprites auth, and records the answer here.

---

## 5. Run status endpoint

`GET /api/status/$runId` (`src/routes/api/status/$runId.ts`).

**Phase 0 stub:** `200` with exactly `{ "status": "idle" }` for every run id.

Phase 3/4 replace this with the real run log and Phase 6 polls it once per second, so the response will grow to carry at least the `PrimitiveState[]` for the 14 canvas nodes. That shape is **not** final yet — the Phase 3/4 owners define it and bump this section.

---

## 6. Change log

| Version | Date | Phase | Change | Affects |
| --- | --- | --- | --- | --- |
| 1 | 2026-12-18 | 0 | Initial contracts: env vars, `src/contracts/*`, Inngest app id + serve endpoint + event names, Sprite HTTP contract, status stub. | All |
| 2 | 2026-12-18 | 0 | `SPRITE_BASE_URL` removed from the env contract; §4.1 rewritten as the open question Phase 2 must close. `OPENROUTER_API_KEY` added to `.env.example`. | 2, 3 |
| 3 | 2026-12-18 | 0 | §3: added the `ministry/ping` placeholder event and the v4 `createFunction` API note. | 3, 4 |
