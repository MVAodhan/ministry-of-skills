# Progress

> **Agent policy — Manual validation only:** All runtime, build, typecheck, and curl/HTTP validation is performed manually by the user. Agents must **not** run terminal validation commands (`tsc`, `pnpm build`, `curl`, test runners, etc.). Rely on editor diagnostics while coding and provide clear manual verification steps at handoff.

## Ministry of Unbans

- [x] Three deterministic parallel checks in `src/server/appealChecks.ts`: `runEffortCheck`, `runSafetyCheck`, `runAccountabilityCheck`.
- [x] Four Inngest functions covering all 12 primitives: `appealIntake`, `appealBatchWrapper`, `vetAppeal`, and `appealReview`. See [`PRIMITIVES.md`](PRIMITIVES.md).
- [x] Head Mod AI judge in `src/server/evaluateAppeal.ts`, with input sanitization, schema validation, and a rule-based fallback.
- [x] Home page with three sample cases, a stage map, and recent dossiers.
- [x] Run page with a live status panel, four-phase React Flow canvas, timeline, case log, and decree.

## Before submission

- [ ] Commit and push everything.
- [ ] Run all three sample cases on the deployed URL. Run progress lives in server memory (`src/server/runStore.ts`), so separate Vercel instances may not share it.
- [ ] Open the public repository in a signed-out browser.
- [ ] Record the demo.
