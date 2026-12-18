import { createFileRoute } from '@tanstack/react-router'

/**
 * Phase 0 stub (PLAN.md Milestone 0.1): answers `{ status: "idle" }` for every
 * run id. Phase 3/4 replace it with the real run log; Phase 6 polls it every
 * second. See docs/CONTRACTS.md §5.
 */
export const Route = createFileRoute('/api/status/$runId')({
  server: {
    handlers: {
      GET: () => Response.json({ status: 'idle' }),
    },
  },
})
