import { createFileRoute } from '@tanstack/react-router'

import { getRunStatus } from '../../../server/runStore'

/**
 * Live run status polled by the run page, backed by the in-memory run store
 * that the Inngest functions update.
 */
export const Route = createFileRoute('/api/status/$runId')({
  server: {
    handlers: {
      GET: ({ params }) => Response.json(getRunStatus(params.runId)),
    },
  },
})
