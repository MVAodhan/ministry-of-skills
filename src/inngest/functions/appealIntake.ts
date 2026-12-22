import type { AppealRequest } from '../../contracts/vet'
import { appendAudit, initRun, updateNode } from '../../server/runStore'
import { inngest } from '../client'

/**
 * Entry-point trigger for `appeal/vet.requested`.
 *
 * - Primitive 8 (Debounce): 5s debounce per `event.data.username` so frantic
 *   double-submissions collapse into the viewer's latest draft.
 * - Primitive 10 (Priority): VIP / mistaken-ban appeals bypass the 20s mod
 *   batch window and dispatch directly to `appeal/review.execute`.
 */
export const appealIntake = inngest.createFunction(
  {
    id: 'appeal-intake',
    name: 'Appeal Intake (Debounce & Priority Router)',
    triggers: { event: 'appeal/vet.requested' },
    debounce: {
      period: '5s',
      key: 'event.data.username',
    },
  },
  async ({ event, step }) => {
    const request = event.data as AppealRequest
    const { runId, username, banReason, appealText, priority } = request

    await step.run('record-debounce', async () => {
      initRun(runId, { username, banReason, appealText, priority })
      updateNode(runId, 'debounce', 'completed', {
        period: '5s',
        key: username,
      })
      appendAudit(
        runId,
        'debounce',
        `Passed 5s anti-spam debounce window for @${username}.`,
        'debounce',
      )
      return { debounced: true }
    })

    if (priority) {
      await step.run('record-priority-bypass', async () => {
        updateNode(runId, 'priority', 'completed', {
          priority: true,
          bypassedBatch: true,
        })
        updateNode(runId, 'batching', 'completed', {
          bypassed: true,
          reason: 'VIP / mistaken-ban priority bypassed the 20s mod batch window.',
        })
        updateNode(runId, 'concurrency-key', 'running', {
          key: username,
          limit: 1,
        })
        appendAudit(
          runId,
          'priority',
          'VIP / mistaken-ban priority enabled — bypassing mod batch window.',
          'priority',
        )
        return { priority: true }
      })

      await step.sendEvent('dispatch-priority-appeal', {
        name: 'appeal/review.execute',
        data: request,
      })

      return { runId, routedTo: 'appeal/review.execute', priority: true }
    }

    await step.run('record-batch-enqueue', async () => {
      updateNode(runId, 'priority', 'completed', {
        priority: false,
        bypassedBatch: false,
      })
      updateNode(runId, 'batching', 'running', {
        maxSize: 3,
        timeout: '20s',
        window: 'mod-review-window',
      })
      appendAudit(
        runId,
        'batching',
        'Standard appeal — queued in the 20s / max-3 Mod Review Window.',
        'batching',
      )
      return { enqueued: true }
    })

    await step.sendEvent('enqueue-batch-appeal', {
      name: 'appeal/vet.batched',
      data: request,
    })

    return { runId, routedTo: 'appeal/vet.batched', priority: false }
  },
)
