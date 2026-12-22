import type { AppealRequest } from '../../contracts/vet'
import { appendAudit, updateNode } from '../../server/runStore'
import { inngest } from '../client'

/**
 * Primitive 11 (Batching): collects up to 3 non-priority unban appeals (or
 * flushes after 20s) under `"mod-review-window"`, then fans out to `vetAppeal`.
 */
export const appealBatchWrapper = inngest.createFunction(
  {
    id: 'appeal-batch-wrapper',
    name: 'Mod Review Batch Window',
    triggers: { event: 'appeal/vet.batched' },
    batchEvents: {
      maxSize: 3,
      timeout: '20s',
      key: '"mod-review-window"',
    },
  },
  async ({ events, step }) => {
    const requests = events.map((ev) => ev.data as AppealRequest)
    const batchSize = requests.length

    await step.run('record-batch-release', async () => {
      for (const req of requests) {
        updateNode(req.runId, 'batching', 'completed', {
          batchSize,
          maxSize: 3,
          timeout: '20s',
        })
        updateNode(req.runId, 'concurrency-key', 'running', {
          key: req.username,
          limit: 1,
        })
        appendAudit(
          req.runId,
          'batching',
          `Released from Mod Review Batch Window (batch size ${batchSize}).`,
          'batching',
        )
      }
      return { batchSize, runIds: requests.map((r) => r.runId) }
    })

    await step.sendEvent(
      'fan-out-batched-appeals',
      requests.map((req) => ({
        name: 'appeal/review.execute',
        data: req,
      })),
    )

    return {
      batchSize,
      dispatchedRunIds: requests.map((r) => r.runId),
    }
  },
)
