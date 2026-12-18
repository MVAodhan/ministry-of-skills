Implementation Plan & Agent Handoff: Ministry of Skill
Deadline: December 23 (today is December 17)
Goal: A deployed Vercel app where hackathon judges sign in via Clerk, submit an AI Agent Skill GitHub repo, and watch an absurdly bureaucratic 12-primitive Inngest workflow inspect it inside a Fly.io Sprite sandbox, visualized live in React Flow, ending in an OpenRouter LLM judge verdict via TanStack AI.

How this plan works: Work is split into 8 Phases, each with numbered Milestones and atomic Checklists. Any agent can pick up any phase or checklist independently across sessions. Every phase ends with a "Definition of Done" and a "Handoff Contract" (what files/contracts must exist for downstream agents).

0. Global Ground Rules (Read First — Every Agent)
Stack (locked): TanStack Start (React) on Vercel · @xyflow/react · Recharts · Inngest TS SDK · Fly.io Sprites · TanStack AI (@tanstack/ai + @tanstack/ai-openrouter) · Clerk (@clerk/tanstack-react-start) · Upstash Redis (@upstash/ratelimit). No database.

12 primitives are mandatory: durable steps, fail fast, invoke, wait for event, sleep & cancel, concurrency keys, throttling, debounce, fan-out, priority, batching, agent evals. Never remove a primitive to "simplify" — simplify its payload instead.

Prompt-injection rule: Raw SKILL.md content must never be sent to the LLM. Only structured scan JSON.

No persistence of repo content. Upstash holds rate-limit counters only.

Environment variables (shared contract, documented in .env.example):
INNGEST_EVENT_KEY, INNGEST_SIGNING_KEY, SPRITE_BASE_URL, SPRITE_AUTH_TOKEN, OPENROUTER_API_KEY, CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN

Branch/commit discipline: One branch per phase (phase-3-workflow), small commits, never leave main broken longer than one session.

Session continuity: Every agent updates docs/PROGRESS.md (current phase, completed checklist items, blockers, next step) before ending a session. Treat that file as the source of truth.

Phase 0 — Project Scaffold & Contracts
Owner: any agent · Est: ~half day · Depends on: nothing

Milestone 0.1 — Runnable skeleton on Vercel

□ Scaffold TanStack Start app (React + Router + Query).
□ Install deps: @xyflow/react, recharts, inngest, @clerk/tanstack-react-start, @upstash/ratelimit, @upstash/redis, @tanstack/ai, @tanstack/ai-openrouter.
□ Add stub route /api/inngest (returns 200, Inngest serve handler wired).
□ Add stub route /api/status/$runId (returns { status: "idle" }).
□ Deploy hello-world to Vercel; confirm /api/inngest reachable and Inngest Dev Server/Cloud can sync.
□ Create .env.example with every variable from §0.
□ Create docs/PROGRESS.md, docs/CONTRACTS.md.
Milestone 0.2 — Shared contracts written before any logic

□ Define TypeScript types in src/contracts/:
VetRequest { runId, repoUrl, priority, userId }

PrimitiveState { id, status: "idle"|"running"|"sleeping"|"waiting"|"failed"|"completed", payload? }

ScanResult { secrets: Finding[], deps: Finding[], injection: Finding[] }

EvalVerdict { safety_score, injection_risk, network_risk, dependency_risk, clarity_score, summary, verdict: "APPROVED"|"QUARANTINED", reasoning }

SpriteInspectResponse { tree: FileNode[], scan: ScanResult }

□ Document Sprite HTTP contract (see Phase 2) in docs/CONTRACTS.md.
Definition of Done: Public Vercel URL loads; Inngest syncs; contracts compile; PROGRESS.md initialized.
Handoff: Repo contains src/contracts/*, .env.example, docs/CONTRACTS.md.

Phase 1 — Auth (Clerk) + Business Rate Limiting (Upstash)
Owner: agent A · Est: ~half day · Depends on: Phase 0

Milestone 1.1 — Clerk

□ Configure Clerk app; add @clerk/tanstack-react-start middleware protecting / and all server actions.
□ Add sign-in UI on landing page (one-click for judges).
□ submitVetRequest, sendSecondOpinion, sendAbort server actions call auth(); return 401 if no userId.
Milestone 1.2 — Upstash rate limiting

□ Implement checkRateLimit(userId, ip) using @upstash/ratelimit sliding window: 3 requests / minute, key = userId (fallback IP).
□ Wire into submitVetRequest: on limit exceeded return 429 with friendly message.
□ Add Inngest function-level rateLimit: { limit: 5, period: "1m" } as workflow-layer backstop (config only; logic in Phase 3).
Definition of Done: Unauthenticated trigger → 401. Fourth trigger in a minute → 429. Clerk session visible in UI.
Handoff: Rate-limit + auth helpers in src/server/guard.ts; documented in PROGRESS.md.

Phase 2 — Fly.io Sprite Sandbox Service
Owner: agent B (can run parallel to Phase 1) · Est: ~1 day · Depends on: Phase 0 contracts

Milestone 2.1 — Sprite HTTP service

□ Build a minimal HTTP server (Node/Bun) to run inside the Sprite, implementing the contract:
POST /checkpoint → create snapshot, return { checkpointId }

POST /inspect → body { repoUrl }; git clone --depth 1 into temp dir; return { tree: FileNode[] }

POST /scan → body { scanType: "secrets"|"deps"|"injection" }; return Finding[]

POST /rollback → body { checkpointId }; restore snapshot

GET /health → 200

□ Static scans are lightweight only (regex-based secret patterns, package.json/requirements parse for deps, heuristic prompt-injection string scan in SKILL.md). No npm install, no builds.
□ Protect with SPRITE_AUTH_TOKEN bearer check.
□ Deploy to Fly.io Sprite; confirm auto sleep/wake by hitting /health after idle.
□ Verify /checkpoint → /inspect → /rollback round-trip manually with curl; record outputs in docs/SPRITE_TEST.md.
Definition of Done: All five endpoints respond correctly against a real public repo; rollback demonstrably reverts files; wake-from-sleep works.
Handoff: SPRITE_BASE_URL + token working; contract matches src/contracts/; docs/SPRITE_TEST.md has sample payloads.

Phase 3 — Inngest Core Workflow (Primitives 1–4)
Owner: agent C · Est: ~1 day · Depends on: Phase 1 (guard), Phase 2 (Sprite)

Milestone 3.1 — Main vetting function skeleton

□ Create vetSkill Inngest function triggered by skill/vet.requested; concurrency: { key: "event.data.repoUrl" }.
□ Primitive 1 (durable steps): wrap fetch_repo, clone_sprite, certify in step.run; append audit entries to an in-memory run log (returned via status endpoint).
□ Primitive 3 (invoke): step.invoke a sub-workflow spriteInspection that calls Sprite /inspect + /scan.
□ Primitive 2 (fail fast): after scans, if secrets or injection findings exceed risk threshold → call Sprite /rollback, return { verdict: "QUARANTINED" } immediately, skip remaining steps.
□ Primitive 4 (wait for event): step.waitForEvent("vetting.second_opinion", { timeout: "2m" }) wired to a sendSecondOpinion server action emitting that event.
□ Add sendAbort action emitting vetting.abort (wired fully in Phase 4).
Definition of Done: A manual skill/vet.requested event runs the function end-to-end in Inngest dashboard, visibly pauses at wait-for-event, and both fail-fast and continue paths are testable with a benign repo and a suspicious repo.
Handoff: src/inngest/functions/vetSkill.ts, spriteInspection.ts; event names documented in docs/CONTRACTS.md.

Phase 4 — Remaining Primitives (5–11)
Owner: agent D (or C continuing) · Est: ~1 day · Depends on: Phase 3

□ Primitive 5 (sleep & cancel): step.sleep("cooling-off", "15s") after clone; cancelOn listens for vetting.abort (kills run mid-sleep).
□ Primitive 6 (concurrency keys): already set in Phase 3 — verify with two simultaneous same-repo requests (second queues).
□ Primitive 7 (throttling): throttle: { limit: 5, period: "1m" } on Sprite-invoking function.
□ Primitive 8 (debounce): debounce: { period: "5s", key: "event.data.repoUrl" } on the trigger function.
□ Primitive 9 (fan-out): Promise.all over three step.run scan calls: secrets / deps / injection.
□ Primitive 10 (priority): if event.data.priority === true, bypass batching (direct invoke) else go through batch queue.
□ Primitive 11 (batching): batchEvents: { maxSize: 3, timeout: "20s", key: "inspection-window" } on a batching wrapper function that fans out to vetSkill.
Definition of Done: Each primitive is observable in the Inngest dashboard logs with a distinct test case. A checklist row in PROGRESS.md maps each primitive → file/line.
Handoff: src/inngest/functions/* complete; docs/PRIMITIVES.md table with primitive → implementation path.

Phase 5 — Agent Evals (Primitive 12) via TanStack AI + OpenRouter
Owner: agent E · Est: ~half day · Depends on: Phase 3 (scan output shape)

□ Implement evaluateSkill(scanJson) using TanStack AI:
ts
import { chat } from "@tanstack/ai";
import { openRouterText } from "@tanstack/ai-openrouter";
□ Sanitization gate (hard requirement): input is only structured scan JSON; strip any raw SKILL.md text and any string matching injection patterns before inclusion.
□ Configure model fallback list in modelOptions.models (primary + ≥2 backups).
□ Enforce structured JSON output matching EvalVerdict (use outputSchema / responseFormat: json_object); validate with a schema parser.
□ Deterministic fallback: if OpenRouter fails or returns malformed JSON → rule-based scoring produces a valid EvalVerdict so the workflow never dead-ends.
□ Wrap as final step.run("agent-evals") in vetSkill; issue certificate payload { hash, timestamp, verdict } (hash = sha256 of scan JSON + verdict).
Definition of Done: Benign repo → APPROVED with scores; suspicious repo → QUARANTINED; forced provider failure → deterministic fallback verdict; no raw SKILL.md text appears in OpenRouter request logs.
Handoff: src/server/evaluateSkill.ts; test fixtures in docs/EVAL_TEST.md.

Phase 6 — React Flow Visualization + Content Panel
Owner: agent F · Est: ~1.5 days · Depends on: Phase 0 contracts, Phase 4/5 status shape

Milestone 6.1 — Live graph

□ Build 14-node React Flow canvas with fixed layout matching the workflow order:
GitHub Source → Debounce → Throttle → Batching → Concurrency Key → Invoke Sprite → Sprite Sandbox → Fan-out → Fail Fast → Sleep → Wait for Event → Priority → Agent Evals → Certificate.
□ Poll /api/status/$runId every 1s via TanStack Query; map status → node state colors (idle gray / running blue pulse / sleeping amber / waiting yellow dashed / failed red / completed green).
□ Node click → drawer showing that step's real payload/log from run state.
□ Interactive controls: yellow "Grant Second Opinion" button (visible when status = waiting, emits vetting.second_opinion); red "Abort" button during sleep (emits vetting.abort). Both Clerk-gated.
Milestone 6.2 — Content panel

□ Skill file tree with per-file risk badges (from SpriteInspectResponse.tree).
□ Summary card (what skill does, network calls, files touched).
□ Recharts radar chart: Safety / Injection / Network / Dependency / Clarity.
□ Certificate card: hash, timestamp, green "APPROVED BY BUREAU" seal or red "QUARANTINED" stamp.
Definition of Done: Submitting a repo animates the full graph live; waiting-node button works; content panel populates from real Sprite + eval data; both benign and malicious sample runs show correct terminal states.
Handoff: src/components/FlowCanvas.tsx, src/components/ContentPanel.tsx, src/routes/index.tsx wired.

Phase 7 — Samples, Polish, Demo Assets, Submission
Owner: agent G · Est: ~1 day · Depends on: all phases

□ Prepare 2 sample repos (public or fixtures): benign-skill (clean SKILL.md + small script), suspicious-skill (fake .env, injection string in SKILL.md, suspicious dep).
□ Add "Try Sample" and "Try Malicious Sample" buttons on landing page.
□ UX pass: loading states, 401/429 messages, mobile-hide or minimal responsive.
□ README: concept, the silly bureau framing, architecture diagram, env vars, local run, how each of the 12 primitives is used (link to docs/PRIMITIVES.md).
□ Record 60s demo video: sign in → benign run → second opinion click → certificate → malicious run → rollback/quarantine.
□ Confirm deployed Vercel URL is public and stable; confirm public GitHub repo.
□ Submit before Dec 23 deadline; update PROGRESS.md to SUBMITTED.
Definition of Done: Judges can visit URL, sign in, run both samples, and complete the interactive flow without manual intervention.

Parallelization Map (Who Can Work Simultaneously)
Track	Phases	Agents	Can start after
Track A	1 (Auth + Rate limit)	A	Phase 0
Track B	2 (Sprite service)	B	Phase 0 contracts
Track C	3 → 4 → 5 (Inngest workflow + evals)	C, then D, then E	Phase 2 contract + Phase 1 guard
Track D	6 (React Flow + panel)	F	Phase 0 contracts (mock status until Phase 4 lands)
Track E	7 (Polish/submission)	G	All above
Critical path: Phase 0 → Phase 2 → Phase 3 → Phase 4 → Phase 6 → Phase 7. Phases 1 and 5 can float.

Session Continuity Protocol (Mandatory for Every Agent)
At the start of a session:

Read docs/PROGRESS.md + docs/CONTRACTS.md.

Pick the first unchecked item in your assigned phase (or any unblocked phase).

Do not modify files owned by another in-progress phase without noting it in PROGRESS.md.

At the end of a session:

Update docs/PROGRESS.md with: phase, completed checkboxes, files touched, known bugs, exact next step for the next agent.

If a contract changed, bump docs/CONTRACTS.md and note which phases are affected.

Definition of "agent-independent pickup": Any agent with repo + .env + this document can resume within 10 minutes using only PROGRESS.md and CONTRACTS.md.
