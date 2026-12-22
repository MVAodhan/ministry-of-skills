# How the Ministry of Unbans uses the 12 primitives

The app uses **all 12 primitives**, spread across **four Inngest functions**. A function is a workflow; a primitive is an Inngest feature that a workflow uses, such as debounce or sleep. One function can use several primitives.

Standard appeals run through all four functions. VIP appeals skip `appealBatchWrapper`, so they use three. This document covers what each function does, when each primitive is triggered, and what happens on every route.

## The four functions

| Function | Triggered by | Job | Primitives |
| --- | --- | --- | --- |
| `appealIntake` | `appeal/vet.requested` | Absorb repeat submissions, then choose the VIP or standard route | Debounce, Priority, Durable Steps |
| `appealBatchWrapper` | `appeal/vet.batched` | Group standard appeals and release them together | Batching, Durable Steps |
| `vetAppeal` | `appeal/review.execute` | Run the case from committee review to decree | Concurrency Keys, Priority, Invoke, Fail Fast, Sleep & Cancel, Wait for Event, Agent Evals, Durable Steps |
| `appealReview` | `step.invoke` from `vetAppeal` | Run three checks and return the findings | Throttling, Fan-out, Durable Steps |

All four live in [`src/inngest/functions/`](../src/inngest/functions).

```mermaid
graph TD
    A[Appeal submitted] --> B[appealIntake: 5s debounce]
    B --> C{VIP priority?}
    C -->|No| D[appealBatchWrapper: 3 appeals or 20s]
    C -->|Yes| E[vetAppeal: one executing step per viewer]
    D --> E
    E -->|step.invoke| F[appealReview: throttled to 5 per minute]
    F --> G[Effort, safety and accountability checks in parallel]
    G --> H{Red flags?}
    H -->|1 critical or 2 high| X[STAY BANNED decree]
    H -->|Clear| I[Sleep 15s]
    I -->|appeal.abort| W[Run cancelled]
    I --> J[Wait up to 2m for a moderator]
    J -->|Denied or timed out| X
    J -->|Approved| K[Head Mod AI evaluation]
    K -->|STAY_BANNED| X
    K -->|UNBANNED| Y[UNBANNED decree]
```

## The 12 primitives at a glance

| # | Primitive | Where | When it is triggered | What happens |
| --- | --- | --- | --- | --- |
| 1 | Durable Steps | All four functions | Each time a `step.run` is reached | The result is saved, so a retry resumes without repeating completed steps |
| 2 | Fail Fast | `vetAppeal` | After the committee returns its findings | 1 critical flag or 2 high flags deny the appeal and skip the remaining review |
| 3 | Invoke | `vetAppeal` → `appealReview` | Once `vetAppeal` starts | The parent run waits for the child run's findings |
| 4 | Wait for Event | `vetAppeal` | After the cool-down | The run pauses for `appeal.mod_decision`, up to 2 minutes |
| 5 | Sleep & Cancel | `vetAppeal` | After the red flag gate passes | The run sleeps for 15 seconds and `appeal.abort` can cancel it |
| 6 | Concurrency Keys | `vetAppeal` | When steps for the same username compete to execute | Only one step per username executes at a time |
| 7 | Throttling | `appealReview` | When more than 5 committee reviews start in a minute | Extra reviews queue until there is capacity |
| 8 | Debounce | `appealIntake` | On every submission | Intake waits for 5 quiet seconds per username, then uses the latest appeal |
| 9 | Fan-out | `appealReview` | After committee check-in | Three checks run as parallel steps |
| 10 | Priority | `appealIntake`, `vetAppeal` | When the VIP box is checked | The appeal skips batching and gets a 120-second queue advantage |
| 11 | Batching | `appealBatchWrapper` | When a standard appeal leaves intake | Appeals are released when 3 arrive or 20 seconds pass |
| 12 | Agent Evals | `vetAppeal` | After a moderator approves | An AI judge gives five scores and the final ruling |

## Step by step

### Phase 1: Intake

**1. Appeal Filed.** `submitAppeal` in [`src/server/actions.ts`](../src/server/actions.ts) checks sign-in and the limit of 3 submissions per minute, creates the run record, and sends `appeal/vet.requested`.

**2. Anti-Spam Pause (Debounce).** Each new appeal for the same username restarts the 5-second timer. When it expires, `appealIntake` starts with the most recent appeal.

```ts
debounce: { period: '5s', key: 'event.data.username' }
```

An earlier appeal replaced during this window never starts, so its run page stays on this stage.

**3. VIP Check (Priority).** Intake branches on `event.data.priority`:

- **VIP:** `record-priority-bypass` runs, then `dispatch-priority-appeal` sends `appeal/review.execute`.
- **Standard:** `record-batch-enqueue` runs, then `enqueue-batch-appeal` sends `appeal/vet.batched`.

`vetAppeal` also sets the priority below. If runs are queued, a VIP appeal is ordered as if it had arrived 120 seconds earlier.

```ts
priority: { run: 'event.data.priority ? 120 : 0' }
```

**4. Batch Window (Batching).** Standard appeals only. One `appealBatchWrapper` run receives the whole batch, then sends one `appeal/review.execute` event per appeal. Each appeal continues in its own run.

```ts
batchEvents: { maxSize: 3, timeout: '20s', key: '"mod-review-window"' }
```

### Phase 2: Dispatch

**5. Viewer Slot (Concurrency Keys).** `vetAppeal` allows one executing step per username. Different viewers do not block each other.

```ts
concurrency: { limit: 1, key: 'event.data.username' }
```

Inngest counts executing steps, not open runs. A run that is sleeping or waiting for an event does not hold the slot, so another appeal from that viewer can progress during those pauses.

**6. Call Committee (Invoke).** `invoke-mod-committee` starts `appealReview` as a separate, linked run. `vetAppeal` continues when it returns the word count and findings.

**7. Pace Control (Throttling).** The committee starts up to 5 runs per minute across the whole app. Extra runs are delayed, not dropped.

```ts
throttle: { limit: 5, period: '1m' }
```

### Phase 3: Committee

**8. Mod Committee.** The child run begins with the durable step `committee-checkin`.

**9. Parallel Checks (Fan-out).** `Promise.all` runs three rule-based steps. No AI is involved.

| Step | Looks for |
| --- | --- |
| `check-effort` | Very short appeals, generic one-liners, thoughtful explanations |
| `check-safety` | Links and scam patterns, ban evasion, hostility, all-caps text |
| `check-accountability` | Blame-shifting excuses, apologies, ownership |

**10. Red Flag Gate (Fail Fast).** `vetAppeal` stores the result in `record-review`, then checks the findings:

- **1 critical flag, or 2 or more high flags:** `fail-fast-deny` stamps a `STAY_BANNED` decree and the run ends. The cool-down, moderator, and AI stages are skipped.
- **Otherwise:** `record-fail-fast-pass` runs and the case continues.

This is a normal early return, not a thrown error, so Inngest shows the run as completed.

### Phase 4: Judgement

**11. Cool-Down (Sleep & Cancel).** `step.sleep('cool-down', '15s')` pauses the run without keeping a server process busy. **Withdraw Appeal** sends `appeal.abort`, matched by `runId`.

```ts
cancelOn: [{ event: 'appeal.abort', if: 'async.data.runId == event.data.runId' }]
```

`cancelOn` covers the whole `vetAppeal` run. The app only shows the button during the cool-down.

**12. Human Sign-Off (Wait for Event).** After `mark-waiting-mod`, the run waits for `appeal.mod_decision` with the same `runId`.

| Outcome | Next |
| --- | --- |
| **Approve Unban** | `record-mod-approval`, then the AI evaluation |
| **Deny Appeal** | `mod-denied` stamps `STAY_BANNED` and the run ends |
| No answer for 2 minutes | `mod-denied` stamps `STAY_BANNED` and the run ends |

**13. Head Mod AI (Agent Evals).** The `agent-evals` step scores sincerity, accountability, safety, community fit, and clarity from 0 to 100, then returns `UNBANNED` or `STAY_BANNED`. The AI has the final say, so it can deny an appeal that a moderator approved.

- The model receives the check findings, username, ban reason, and word count. It does not receive the appeal text.
- The response is validated against a Zod schema.
- If the API key is missing, the request fails, or the response is invalid, rule-based scoring produces the verdict.

See [`src/server/evaluateAppeal.ts`](../src/server/evaluateAppeal.ts).

**14. Official Decree (Durable Steps).** `certify` hashes the findings and verdict with SHA-256, timestamps the result, and closes the case.

## Which primitives each sample case shows

| Sample case | Route | Result |
| --- | --- | --- |
| **The sincere apology** | Debounce → VIP bypass → committee → sleep → human sign-off → AI → decree | Your decision, then the AI ruling |
| **“My little brother did it”** | Debounce → VIP bypass → committee → Fail Fast → decree | `STAY_BANNED`, because it contains a link |
| **The patient lurker** | Debounce → batch window → committee → sleep → human sign-off → AI → decree | Your decision, then the AI ruling |

Some primitives only have a visible effect under the right conditions:

- **Debounce:** submit twice for the same username within 5 seconds. Only the latest appeal runs.
- **Batching:** submit three standard appeals with different usernames within 20 seconds. They are released together.
- **Cancel:** click **Withdraw Appeal** during the cool-down.
- **Concurrency Keys and Throttling:** these limits are always configured, but a single appeal will usually pass straight through.

## Durable steps by function

| Function | `step.run` steps |
| --- | --- |
| `appealIntake` | `record-debounce`, then `record-priority-bypass` or `record-batch-enqueue` |
| `appealBatchWrapper` | `record-batch-release` |
| `appealReview` | `committee-checkin`, `check-effort`, `check-safety`, `check-accountability` |
| `vetAppeal` | `acquire-slot`, `record-review`, `fail-fast-deny` or `record-fail-fast-pass`, `mark-waiting-mod`, `mod-denied` or `record-mod-approval`, `agent-evals`, `certify` |

## Extra safeguard: rate limiting

`vetAppeal` also has a `rateLimit` of 5 runs per minute across the whole app, set in [`src/inngest/config.ts`](../src/inngest/config.ts). Unlike throttling, rate limiting **skips** excess runs instead of queueing them. A skipped appeal stays on the Viewer Slot stage and must be submitted again.
