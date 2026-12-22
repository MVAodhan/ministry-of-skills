import type { InngestFunction } from 'inngest'

/**
 * Workflow-layer rate-limit backstop for `vetAppeal`.
 *
 * The application layer (`src/server/guard.ts`) enforces 3 requests/minute per
 * user/IP via Upstash sliding window. This Inngest function-level `rateLimit`
 * applies across all users and skips excess runs instead of queueing them.
 */
export const VET_APPEAL_RATE_LIMIT = {
  limit: 5,
  period: '1m',
} as const satisfies NonNullable<InngestFunction.Options['rateLimit']>
