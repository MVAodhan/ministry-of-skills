# Progress

**Last updated:** 2026-12-18 · **Current phase:** Phase 0 — Project Scaffold & Contracts
**Source of truth for session handoff** (PLAN.md, Session Continuity Protocol). Read this plus `docs/CONTRACTS.md` before starting.

---

## Phase 0 checklist

### Milestone 0.1 — Runnable skeleton on Vercel

- [x] Scaffold TanStack Start app (React + Router) — scaffolded with Clerk, Tailwind, Vite 8, Nitro.
- [ ] Scaffold … **+ Query** — `@tanstack/react-query@5.108.7` is installed, but no `QueryClient`/provider is wired into `src/router.tsx` and `src/routes/__root.tsx` yet. See Blocker 1.
- [x] Install deps — all 8 present. `recharts@3.8.0` arrived with the shadcn chart component.
- [x] Stub route `/api/inngest` — Inngest serve handler wired (`GET`/`POST`/`PUT`).
- [x] Stub route `/api/status/$runId` — returns `{ status: "idle" }`.
- [ ] Deploy hello-world to Vercel; confirm `/api/inngest` reachable and Inngest can sync. Needs a Vercel deploy. See Blocker 3.
- [x] `.env.example` complete — `OPENROUTER_API_KEY` added this session; `SPRITE_BASE_URL` deliberately removed by the user (see `docs/CONTRACTS.md` §4.1). The duplicated `INNGEST_SIGNING_KEY` / `INNGEST_EVENT_KEY` block is still there and is cosmetic only.
- [x] `docs/PROGRESS.md`, `docs/CONTRACTS.md` created.

### Milestone 0.2 — Shared contracts written before any logic

- [x] Types in `src/contracts/`: `VetRequest`, `PrimitiveState`, `ScanResult`, `EvalVerdict`, `SpriteInspectResponse`, plus the supporting `Finding`, `FileNode`, `ScanType`, `Severity`, `PrimitiveStatus`, `Verdict`, `Certificate` and the Sprite wire types.
- [x] Sprite HTTP contract documented in `docs/CONTRACTS.md` §4.

**Definition of Done status:** contracts compile-check pending (no build run — see Blocker 2); Vercel deploy and Inngest sync outstanding (Blocker 3).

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
| `docs/CONTRACTS.md` | new, now v2 (SPRITE_BASE_URL removed from the env contract) |
| `docs/PROGRESS.md` | new |
| `.env.example` | appended `OPENROUTER_API_KEY=` (no other line touched) |

No files owned by other phases were modified. Nothing was committed — the repo has no commits yet and PLAN.md's one-branch-per-phase rule was left for you to apply.

**Added by the user since the last session** (verified, not edited by an agent): `components.json` (shadcn `base-nova` style), `src/components/ui/button.tsx`, `src/components/ui/card.tsx`, `src/components/ui/chart.tsx`, `src/lib/utils.ts`, the shadcn theme in `src/styles.css`, and the deps `shadcn@4.24.1`, `cn@0.5.2`, `@base-ui/react`, `class-variance-authority`, `tw-animate-css`, `@fontsource-variable/geist`, `recharts@3.8.0`, plus `@xyflow/react@13.1.0` and `@tanstack/react-query@5.108.7`.

---

## Blockers / needs a human

1. **Query provider is not wired.** `@tanstack/react-query` is installed but nothing creates a `QueryClient` or mounts `QueryClientProvider`, so the "+ Query" half of the scaffold is open and Phase 6 polling has no client to use. Small code task in `src/router.tsx` + `src/routes/__root.tsx`.

2. **Nothing has been compiled yet.** `src/routeTree.gen.ts` still has no `/api/inngest` or `/api/status/$runId`, so the editor's typecheck still reports the two `Argument of type '"/api/inngest"' is not assignable to parameter of type '"/"'` errors (same for `/api/status/$runId`). They clear as soon as `pnpm dev` or `pnpm build` regenerates the route tree. The shadcn setup has never been built either, so it is unverified until that run.

3. **No Vercel deploy yet**, so "public URL loads" and "Inngest syncs" are unverified. Needs your Vercel project (no `.vercel` link in the repo).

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
- **The app now registers one placeholder function (`phase0Ping`).** The Inngest Dev Server refuses to sync an app with zero functions — it shows "Not Synced · Error: No functions registered within your app" — so an empty registry blocked the Milestone 0.1 sync check. `src/inngest/functions/ping.ts` registers a no-op on the `ministry/ping` event; nothing sends that event, so it only runs if triggered manually from the dev server UI. Phase 3 deletes it when `vetSkill` and `spriteInspection` land.
- **Inngest v4 changed `createFunction`.** It is now `createFunction(options, handler)` with triggers inside the options (`triggers: { event: 'name' }` or `{ cron }`, single or array); the v3 three-argument form does not typecheck on `inngest@4.28.0`. PLAN.md's Phase 3/4 snippets are v3-style and need adjusting. Details in `docs/CONTRACTS.md` §3.

---

## Next step

1. Confirm the Inngest Dev Server now shows `ministry-of-skills` as **Synced** with 1 function (`phase0-ping`). Optionally send a `ministry/ping` event from its UI to smoke-test the execution path.
2. Wire the `QueryClient` + provider into `src/router.tsx` and `src/routes/__root.tsx` (Blocker 1).
3. Run `pnpm build && pnpm exec tsc --noEmit` and fix anything it reports (Blocker 2) — this is also the first compile of the shadcn setup.
4. Deploy to Vercel and confirm `/api/inngest` syncs in Inngest (Blocker 3) to close Milestone 0.1.
5. Then Phase 1 (auth + rate limiting) and Phase 2 (Sprite service) can start in parallel — Phase 2 only needs the contracts in `src/contracts/*`, plus the addressing decision in `docs/CONTRACTS.md` §4.1.
