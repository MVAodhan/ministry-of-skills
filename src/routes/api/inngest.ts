import { createFileRoute } from '@tanstack/react-router'
import { serve } from 'inngest/edge'

import { inngest } from '../../inngest/client'
import { functions } from '../../inngest/functions'

/**
 * Inngest serve endpoint (PLAN.md Milestone 0.1).
 *
 * - `GET`  introspection — 200 in dev mode; in cloud mode it requires a valid
 *   `x-inngest-signature`, so an unsigned GET answers 401 by design.
 * - `PUT`  app sync / function registration.
 * - `POST` function execution callbacks from Inngest.
 */
const handler = serve({ client: inngest, functions })

export const Route = createFileRoute('/api/inngest')({
  server: {
    handlers: {
      GET: ({ request }) => handler(request),
      POST: ({ request }) => handler(request),
      PUT: ({ request }) => handler(request),
    },
  },
})
