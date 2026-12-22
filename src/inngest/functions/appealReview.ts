import type { AppealCheckResult, AppealReviewResponse } from '../../contracts/scan'
import {
  runAccountabilityCheck,
  runEffortCheck,
  runSafetyCheck,
} from '../../server/appealChecks'
import { appendAudit, updateNode } from '../../server/runStore'
import { inngest } from '../client'

export interface AppealReviewInput {
  runId: string
  username: string
  appealText: string
}

/**
 * Sub-workflow invoked via `step.invoke` from `vetAppeal` (Primitive 3).
 *
 * - Primitive 7 (Throttling): `throttle: { limit: 5, period: '1m' }` smooths
 *   Mod Sub-Committee invocations.
 * - Primitive 9 (Fan-out): `Promise.all` runs the three deterministic checks
 *   (`effort`, `safety`, `accountability`) in parallel durable steps.
 */
export const appealReview = inngest.createFunction(
  {
    id: 'appeal-review',
    name: 'Mod Sub-Committee Review',
    triggers: { event: 'appeal/subcommittee.requested' },
    throttle: {
      limit: 5,
      period: '1m',
    },
  },
  async ({ event, step }): Promise<AppealReviewResponse> => {
    const { runId, username, appealText } = event.data as AppealReviewInput

    await step.run('committee-checkin', async () => {
      updateNode(runId, 'throttle', 'completed', { limit: 5, period: '1m' })
      updateNode(runId, 'mod-committee', 'running', { username })
      appendAudit(
        runId,
        'mod_committee',
        `Passed Mod Sub-Committee throttle (5/1m) for @${username}.`,
        'mod-committee',
      )
      return { checkedIn: true }
    })

    // Primitive 9 (Fan-out): 3 deterministic checks in parallel durable steps.
    updateNode(runId, 'fan-out', 'running', {
      checks: ['effort', 'safety', 'accountability'],
    })

    const [effort, safety, accountability] = await Promise.all([
      step.run('check-effort', () => runEffortCheck(appealText)),
      step.run('check-safety', () => runSafetyCheck(appealText)),
      step.run('check-accountability', () => runAccountabilityCheck(appealText)),
    ])

    const checks: AppealCheckResult = { effort, safety, accountability }
    const words = appealText.trim().split(/\s+/).filter(Boolean)

    const riskCount = [...effort, ...safety, ...accountability].filter(
      (f) => !f.positive,
    ).length
    const positiveCount = [...effort, ...safety, ...accountability].filter(
      (f) => f.positive,
    ).length

    updateNode(runId, 'mod-committee', 'completed', {
      wordCount: words.length,
      charCount: appealText.trim().length,
    })
    updateNode(runId, 'fan-out', 'completed', {
      parallel: true,
      riskFlags: riskCount,
      positiveSignals: positiveCount,
    })
    appendAudit(
      runId,
      'fan_out',
      `Parallel mod checks complete: ${positiveCount} positive signal(s), ${riskCount} risk flag(s).`,
      'fan-out',
    )

    return {
      wordCount: words.length,
      charCount: appealText.trim().length,
      checks,
    }
  },
)
