# Progress

**Last updated:** 2026-12-19 · **Current phase:** Phase 0 — Project Scaffold & Contracts (complete)
**Source of truth for session handoff** (PLAN.md, Session Continuity Protocol). Read this plus `docs/CONTRACTS.md` before starting.

---

## Phase 0 checklist

### Milestone 0.1 — Runnable skeleton on Vercel

- [x] Scaffold TanStack Start app (React + Router) — scaffolded with Clerk, Tailwind, Vite 8, Nitro.
- [x] Scaffold … **+ Query** — `QueryClient` created in `src/router.tsx` and passed as router context; `<QueryClientProvider>` mounted in the root shell (`src/routes/__root.tsx`). Verified: both files typecheck clean and the dev server renders the page with no runtime error.
- [x] Install deps — all 8 present. `recharts@3.8.0` arrived with the shadcn chart component.
- [x] Stub route `/api/inngest` — Inngest serve handler wired (`GET`/`POST`/`PUT`).
- [x] Stub route `/api/status/$runId` — returns `{ status: "idle" }`.
- [x] Deploy hello-world to Vercel — deployed on a custom domain (user, 2026-12-18). The Vercel build passing also proves `pnpm build` works.
- [x] `/api/inngest` and `/api/status/$runId` verified reachable on the deployed domain (`https://www.minoskill.xyz`, 2026-12-18): status returns 200 `{"status":"idle"}`; `/api/inngest` returns 401 to an unsigned request, which is the healthy cloud-mode answer. The apex `minoskill.xyz` 308-redirects to `www`, so use the www host everywhere.
- [x] Inngest **Cloud** sync confirmed (2026-12-19): app `ministry-of-skills` is attached in **Production** at `https://www.minoskill.xyz/api/inngest`, and a `ministry/ping` event ran `phase0-ping` to **Completed** in 446 ms with step output `{ "ok": true, "at": "2026-12-18T12:40:44.306Z" }` (run `01MA4JPH7ZC023NSTX4GD71491`). That proves Cloud → deployed endpoint → step execution end to end, not just registration.
- [x] `.env.example` complete — `OPENROUTER_API_KEY` added this session; `SPRITE_BASE_URL` deliberately removed by the user (see `docs/CONTRACTS.md` §4.1). The duplicated `INNGEST_SIGNING_KEY` / `INNGEST_EVENT_KEY` block is still there and is cosmetic only.
- [x] `docs/PROGRESS.md`, `docs/CONTRACTS.md` created.

### Milestone 0.2 — Shared contracts written before any logic

- [x] Types in `src/contracts/`: `VetRequest`, `PrimitiveState`, `ScanResult`, `EvalVerdict`, `SpriteInspectResponse`, plus the supporting `Finding`, `FileNode`, `ScanType`, `Severity`, `PrimitiveStatus`, `Verdict`, `Certificate` and the Sprite wire types.
- [x] Sprite HTTP contract documented in `docs/CONTRACTS.md` §4.

**Definition of Done status:** met. Public URL loads, Vercel build passes, both API routes answer correctly on `https://www.minoskill.xyz`, contracts exist and typecheck, Inngest Cloud syncs *and executes* against the deployment, and the Query provider is wired. Local `pnpm exec tsc --noEmit` has not been run, but the editor typecheck is clean and the Vercel build passed.

---

## Files touched this session

| File | Status |
| --- | --- |
| `src/contracts/vet.ts` | new |
| `src/contracts/scan.ts` | new |
| `src/contracts/eval.ts` | new |
| `src/contracts/sprite.ts` | new |
| `src/contracts/index.ts` | new |
| `src/inngest/client.ts` | new |
| `src/inngest/functions/index.ts` | new — registry, now exports `phase0Ping` |
| `src/inngest/functions/ping.ts` | new — Phase 0 placeholder so the app can sync |
| `src/routes/api/inngest.ts` | new |
| `src/routes/api/status/$runId.ts` | new |
| `docs/CONTRACTS.md` | new, now v3 (SPRITE_BASE_URL removed; `ministry/ping` placeholder + v4 API note) |
| `docs/PROGRESS.md` | new |
| `src/router.tsx` | modified — creates the `QueryClient` and passes it as router context |
| `src/routes/__root.tsx` | modified — root route context + `<QueryClientProvider>` in the shell |
| `.env.example` | appended `OPENROUTER_API_KEY=` (no other line touched) |

No files owned by other phases were modified. **Git:** everything above is committed as `ad45752 phase 0 init` on `main`, pushed to `origin/main`, working tree clean. Only `.env.example` is tracked among env files — `.env.local` is gitignored, so no keys were committed. The commit went straight to `main` rather than a per-phase branch; from here on, PLAN.md's one-branch-per-phase rule (`phase-1-auth`, …) is the pattern to follow.

**Added by the user since the last session** (verified, not edited by an agent): `components.json` (shadcn `base-nova` style), `src/components/ui/button.tsx`, `src/components/ui/card.tsx`, `src/components/ui/chart.tsx`, `src/lib/utils.ts`, the shadcn theme in `src/styles.css`, and the deps `shadcn@4.24.1`, `cn@0.5.2`, `@base-ui/react`, `class-variance-authority`, `tw-animate-css`, `@fontsource-variable/geist`, `recharts@3.8.0`, plus `@xyflow/react@13.1.0` and `@tanstack/react-query@5.108.7`.

---

## Blockers / needs a human

None. Phase 0 is functionally complete; what remains is committing and starting Phase 1.

### Resolved

- **Query provider wired (2026-12-19).** `src/router.tsx` creates a `QueryClient` per router instance and passes it as router `context` — fresh per SSR request, one per browser session, reachable from loaders as `context.queryClient`. `src/routes/__root.tsx` uses `createRootRouteWithContext<{ queryClient: QueryClient }>()` and the shell mounts `<QueryClientProvider>` around `<ClerkProvider>`. Both files typecheck clean, and the dev server renders the page with no runtime error — which also confirms `Route.useRouteContext()` is available inside `shellComponent`.

- **Inngest Cloud sync.** The Vercel connector's first attempt failed ("We could not reach your URL") because it targeted `https://ministry-of-skills-ajtqhdfr-aodhan.vercel.app/api/inngest`, which returns **404 DEPLOYMENT_NOT_FOUND** — that deployment no longer exists. Syncing manually by URL against `https://www.minoskill.xyz/api/inngest` attached the app in Production, and a `ministry/ping` run completed successfully. The failed attempt remains as an "unattached sync" record; Inngest documents no delete for those and it blocks nothing.
- **The Vercel connector is still connected** (the user could not find a way to remove it) and will re-sync on every deploy. If it ever targets a dead or protected deployment it will produce another unattached sync; the manual URL sync remains the source of truth. If it becomes noise, disconnect the integration from the Vercel side.

---

## Decisions and known issues

- **`SPRITE_BASE_URL` is no longer in the env contract.** The user removed it from `.env.example` and `.env.local` on 2026-12-18. PLAN.md Phases 2–3 still assume a service URL, so Phase 2 must either resolve the in-sprite URL at runtime or drop the in-sprite HTTP service and drive the sandbox through `@fly/sprites`. `docs/CONTRACTS.md` §4.1 spells out both options. Note the SDK default (`https://api.sprites.dev`) is the control-plane API, not the in-sprite service.
- **shadcn UI is initialised and its dependency set is complete.** `components.json` uses the `base-nova` style, whose `src/lib/utils.ts` is `export { cn } from "cn"` — so the absence of `clsx` and `tailwind-merge` is expected, not a gap. `src/components/ui/chart.tsx` imports `recharts` (3.8.0) and carries the polar/radar styling hooks, so the Phase 6.2 radar chart can use it directly. Nothing imports the `@/` alias yet; `tsconfig.json` maps `@/*` → `./src/*` and Vite 8 resolves tsconfig paths, so future shadcn components will resolve.
- **Nit:** `components.json` sets `tailwind.config` to `tailwind.config.js`, but no such file exists (Tailwind v4 needs none). Harmless today; the CLI may object when adding components later — set it to `""` if it does.
- **Env keys are present in `.env.local`** (confirmed by the user). An earlier note in this file claimed they were placeholders; that was a heuristic read of value prefixes and is superseded — the values were not re-inspected.
- **Clerk publishable key is `VITE_CLERK_PUBLISHABLE_KEY`**, not PLAN.md §0's `CLERK_PUBLISHABLE_KEY` — the SDK needs the `VITE_` prefix to reach the browser. Recorded in `docs/CONTRACTS.md` §1.
- **Unsigned `GET /api/inngest` answers 401 in cloud mode.** Inngest verifies the signature in cloud mode; 200 is only expected in dev mode or for signed requests. Not a bug.
- **Sprite auth mode is an open question for Phase 2** (`docs/CONTRACTS.md` §4.2): Sprites' own URL auth (`auth: 'sprite'`) versus the app-level bearer token PLAN.md describes.
- **`SpriteRollbackResponse` and the Sprite error shape are proposed, not plan-mandated.** Phase 2 confirms or bumps them.
- **Use relative imports, not the `#/` alias, for directory imports.** `#/inngest/client` resolves, but `#/inngest/functions` (a directory with `index.ts`) does not: TypeScript resolves `#/*` through the `package.json` `imports` field, which does not do directory-index lookup. `src/routes/api/inngest.ts` uses relative paths for that reason; either rename the registry file or keep using relative imports for it.
- **The app registers one placeholder function (`phase0Ping`).** The Inngest Dev Server refuses to sync an app with zero functions — it shows "Not Synced · Error: No functions registered within your app" — so an empty registry blocked the Milestone 0.1 sync check. `src/inngest/functions/ping.ts` registers a no-op on the `ministry/ping` event; nothing sends that event, so it only runs when triggered by hand (dev server UI or `POST https://inn.gs/e/<event key>` with body `[{"name":"ministry/ping","data":{}}]`). Phase 3 deletes it when `vetSkill` and `spriteInspection` land.
- **Inngest v4 changed `createFunction`.** It is now `createFunction(options, handler)` with triggers inside the options (`triggers: { event: 'name' }` or `{ cron }`, single or array); the v3 three-argument form does not typecheck on `inngest@4.28.0`. PLAN.md's Phase 3/4 snippets are v3-style and need adjusting. Details in `docs/CONTRACTS.md` §3.

---

## Next step

1. Commit the uncommitted work (Query provider in `src/router.tsx` / `src/routes/__root.tsx`, plus the `docs/` updates), then start Phase 1 (Clerk auth + Upstash rate limiting) on a `phase-1-auth` branch.
2. Phase 2 (Sprite service) can run in parallel — it only needs the contracts in `src/contracts/*`, plus the addressing decision in `docs/CONTRACTS.md` §4.1.
3. Remember to **resync** the Inngest app (or rely on the Vercel connector) after any deploy that changes function definitions — Phase 3 adds the first real functions and removes `phase0Ping`.
