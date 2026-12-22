import { createHash } from 'node:crypto'

import type { Certificate, Verdict } from '../../contracts/eval'
import type { AppealCheckResult } from '../../contracts/scan'
import type { AppealRequest } from '../../contracts/vet'
import {
  computeDeterministicVerdict,
  evaluateAppealWithMeta,
  sanitizeAppealInput,
} from '../../server/evaluateAppeal'
import {
  appendAudit,
  setRunFailFastReason,
  setRunReview,
  setRunStatus,
  setRunVerdict,
  updateNode,
} from '../../server/runStore'
import { inngest } from '../client'
import { VET_APPEAL_RATE_LIMIT } from '../config'
import { appealReview } from './appealReview'

function buildCertificate(
  checks: AppealCheckResult,
  verdict: Verdict,
): Certificate {
  const hash = createHash('sha256')
    .update(JSON.stringify({ checks, verdict }))
    .digest('hex')

  return {
    hash,
    timestamp: new Date().toISOString(),
    verdict,
  }
}

/**
 * Primitive 2 (Fail Fast): immediately deny appeals with any `critical` flag
 * (scam link, ban evasion, hostility, zero-effort < 20 chars) or >= 2 high flags.
 */
function exceedsFailFastThreshold(checks: AppealCheckResult): {
  failed: boolean
  reason: string
} {
  const allRisks = [
    ...checks.effort,
    ...checks.safety,
    ...checks.accountability,
  ].filter((f) => !f.positive)

  const critical = allRisks.filter((f) => f.severity === 'critical')
  if (critical.length > 0) {
    return {
      failed: true,
      reason: `Auto-denied: ${critical.map((c) => c.label).join(', ')}.`,
    }
  }

  const high = allRisks.filter((f) => f.severity === 'high')
  if (high.length >= 2) {
    return {
      failed: true,
      reason: `Auto-denied: multiple high-severity flags (${high.map((h) => h.label).join(', ')}).`,
    }
  }

  return { failed: false, reason: 'Cleared automated mod screen.' }
}

/**
 * Main Twitch Unban Appeal workflow (all 12 Inngest primitives).
 */
export const vetAppeal = inngest.createFunction(
  {
    id: 'vet-appeal',
    name: 'Twitch Unban Appeal Pipeline',
    triggers: { event: 'appeal/review.execute' },
    concurrency: {
      limit: 1,
      key: 'event.data.username',
    },
    priority: {
      run: 'event.data.priority ? 120 : 0',
    },
    cancelOn: [
      {
        event: 'appeal.abort',
        if: 'async.data.runId == event.data.runId',
      },
    ],
    rateLimit: VET_APPEAL_RATE_LIMIT,
  },
  async ({ event, step }) => {
    const request = event.data as AppealRequest
    const { runId, username, banReason, appealText, priority, userId } = request

    // Primitive 1 — Durable step: acquire per-username concurrency slot
    await step.run('acquire-slot', async () => {
      updateNode(runId, 'concurrency-key', 'completed', {
        key: username,
        limit: 1,
      })
      updateNode(runId, 'invoke-review', 'running', { username })
      updateNode(runId, 'throttle', 'running', { limit: 5, period: '1m' })
      appendAudit(
        runId,
        'acquire_slot',
        `Acquired concurrency slot for @${username} (filed by ${userId}, priority=${String(priority)}).`,
        'concurrency-key',
      )
      return { runId, username }
    })

    // Primitive 3 — Invoke sub-workflow: Mod Sub-Committee parallel checks
    const review = await step.invoke('invoke-mod-committee', {
      function: appealReview,
      data: { runId, username, appealText },
    })

    await step.run('record-review', async () => {
      updateNode(runId, 'invoke-review', 'completed', {
        wordCount: review.wordCount,
      })
      setRunReview(runId, review)
      appendAudit(
        runId,
        'record_review',
        `Mod Sub-Committee returned deterministic audit (${review.wordCount} words).`,
        'invoke-review',
      )
      return { recorded: true }
    })

    // Primitive 2 — Fail Fast: auto-deny scam/hostile/zero-effort appeals
    const riskCheck = exceedsFailFastThreshold(review.checks)
    if (riskCheck.failed) {
      const denied = await step.run('fail-fast-deny', async () => {
        updateNode(runId, 'fail-fast', 'failed', { reason: riskCheck.reason })
        const fallbackVerdict = computeDeterministicVerdict(
          sanitizeAppealInput(review.checks, {
            runId,
            username,
            banReason,
            wordCount: review.wordCount,
          }),
        )
        const finalVerdict = {
          ...fallbackVerdict,
          verdict: 'STAY_BANNED' as const,
          summary: riskCheck.reason,
        }
        const certificate = buildCertificate(review.checks, 'STAY_BANNED')
        updateNode(runId, 'certificate', 'failed', certificate)
        setRunFailFastReason(runId, riskCheck.reason)
        setRunVerdict(runId, finalVerdict, certificate)
        setRunStatus(runId, 'denied')
        appendAudit(
          runId,
          'fail_fast',
          `Fail-fast triggered: ${riskCheck.reason}`,
          'fail-fast',
        )
        return { finalVerdict, certificate }
      })

      return {
        runId,
        verdict: 'STAY_BANNED' as const,
        reason: riskCheck.reason,
        evalVerdict: denied.finalVerdict,
        certificate: denied.certificate,
      }
    }

    await step.run('record-fail-fast-pass', async () => {
      updateNode(runId, 'fail-fast', 'completed', { passed: true })
      updateNode(runId, 'sleep', 'sleeping', {
        duration: '15s',
        cancelEvent: 'appeal.abort',
      })
      setRunStatus(runId, 'sleeping')
      appendAudit(
        runId,
        'cool_down',
        'Entering mandatory 15s Chat Cool-Down Timer (click Withdraw Appeal to abort).',
        'sleep',
      )
      return { passed: true }
    })

    // Primitive 5 — Sleep & Cancel: 15s cool-down; cancelOn listens for appeal.abort
    await step.sleep('cool-down', '15s')

    // Primitive 4 — Wait for Event: human mod sign-off (2m timeout)
    await step.run('mark-waiting-mod', async () => {
      updateNode(runId, 'sleep', 'completed', {
        duration: '15s',
        aborted: false,
      })
      updateNode(runId, 'wait-for-event', 'waiting', {
        event: 'appeal.mod_decision',
        timeout: '2m',
      })
      setRunStatus(runId, 'waiting')
      appendAudit(
        runId,
        'wait_for_event',
        'Cool-down complete. Waiting for a human mod to click Approve Unban (2m timeout).',
        'wait-for-event',
      )
      return { waiting: true }
    })

    const modDecision = await step.waitForEvent('wait-for-mod-decision', {
      event: 'appeal.mod_decision',
      timeout: '2m',
      if: 'async.data.runId == event.data.runId',
    })

    if (!modDecision || modDecision.data?.approved === false) {
      const reason = !modDecision
        ? 'No moderator responded within 2 minutes.'
        : 'Moderator denied the unban appeal.'

      const denied = await step.run('mod-denied', async () => {
        updateNode(runId, 'wait-for-event', 'failed', { reason })
        const fallbackVerdict = computeDeterministicVerdict(
          sanitizeAppealInput(review.checks, {
            runId,
            username,
            banReason,
            wordCount: review.wordCount,
          }),
        )
        const finalVerdict = {
          ...fallbackVerdict,
          verdict: 'STAY_BANNED' as const,
          summary: reason,
        }
        const certificate = buildCertificate(review.checks, 'STAY_BANNED')
        updateNode(runId, 'certificate', 'failed', certificate)
        setRunVerdict(runId, finalVerdict, certificate)
        setRunStatus(runId, 'denied')
        appendAudit(runId, 'wait_for_event', reason, 'wait-for-event')
        return { finalVerdict, certificate }
      })

      return {
        runId,
        verdict: 'STAY_BANNED' as const,
        reason,
        evalVerdict: denied.finalVerdict,
        certificate: denied.certificate,
      }
    }

    await step.run('record-mod-approval', async () => {
      updateNode(runId, 'wait-for-event', 'completed', {
        approved: true,
        approvedBy: modDecision.data?.userId,
      })
      setRunStatus(runId, 'running')
      appendAudit(
        runId,
        'wait_for_event',
        `Human mod (${String(modDecision.data?.userId ?? 'mod')}) approved the appeal.`,
        'wait-for-event',
      )
      return { approved: true }
    })

    // Primitive 12 — Agent Evals: Head Mod LLM judge via TanStack AI + OpenRouter
    const evalOutcome = await step.run('agent-evals', async () => {
      updateNode(runId, 'agent-evals', 'running', { provider: 'openrouter' })
      const res = await evaluateAppealWithMeta(review.checks, {
        runId,
        username,
        banReason,
        wordCount: review.wordCount,
      })
      updateNode(runId, 'agent-evals', 'completed', {
        source: res.source,
        verdict: res.verdict.verdict,
        sincerity_score: res.verdict.sincerity_score,
        accountability_score: res.verdict.accountability_score,
        ...(res.fallbackReason ? { fallbackReason: res.fallbackReason } : {}),
      })
      appendAudit(
        runId,
        'agent_evals',
        `Head Mod Judge (${res.source}) ruled ${res.verdict.verdict} (sincerity=${res.verdict.sincerity_score}, accountability=${res.verdict.accountability_score}).`,
        'agent-evals',
      )
      return res
    })

    // Primitive 1 — Durable step: stamp official Mod Decree certificate
    const certified = await step.run('certify', async () => {
      const finalVerdict = evalOutcome.verdict.verdict
      const certificate = buildCertificate(review.checks, finalVerdict)
      updateNode(
        runId,
        'certificate',
        finalVerdict === 'UNBANNED' ? 'completed' : 'failed',
        certificate,
      )
      setRunVerdict(runId, evalOutcome.verdict, certificate)
      setRunStatus(runId, finalVerdict === 'UNBANNED' ? 'completed' : 'denied')
      appendAudit(
        runId,
        'certify',
        `Stamped official ${finalVerdict} decree (${certificate.hash.slice(0, 12)}…).`,
        'certificate',
      )
      return { certificate }
    })

    return {
      runId,
      verdict: evalOutcome.verdict.verdict,
      evalSource: evalOutcome.source,
      evalVerdict: evalOutcome.verdict,
      certificate: certified.certificate,
    }
  },
)
