import { createServerFn } from '@tanstack/react-start'
import {
  setResponseHeader,
  setResponseStatus,
} from '@tanstack/react-start/server'
import { z } from 'zod'

import type { AppealRequest } from '../contracts/vet'
import { inngest } from '../inngest/client'
import { checkRateLimit, getClientIp, requireAuth } from './guard'
import {
  appendAudit,
  initRun,
  setRunStatus,
  updateNode,
} from './runStore'

const submitAppealSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, 'Username must be at least 2 characters.')
    .max(40, 'Username must be 40 characters or fewer.')
    .transform((v) => v.replace(/^@+/, '')),
  banReason: z
    .string()
    .trim()
    .min(3, 'Please provide the ban reason.')
    .max(160, 'Ban reason must be 160 characters or fewer.'),
  appealText: z
    .string()
    .trim()
    .min(3, 'Please enter an appeal message.')
    .max(1000, 'Appeal message must be 1000 characters or fewer.'),
  priority: z.boolean().optional().default(false),
  runId: z.string().trim().min(1).optional(),
})

const modDecisionSchema = z.object({
  runId: z.string().trim().min(1, 'runId is required.'),
  approved: z.boolean().optional().default(true),
  notes: z.string().trim().max(500).optional(),
})

const abortSchema = z.object({
  runId: z.string().trim().min(1, 'runId is required.'),
  reason: z.string().trim().max(500).optional(),
})

export type SubmitAppealResponse =
  | {
    ok: true
    status: 200
    request: AppealRequest
    rateLimit: {
      limit: number
      remaining: number
      reset: number
    }
  }
  | {
    ok: false
    status: 401
    error: string
  }
  | {
    ok: false
    status: 429
    error: string
    retryAfterSeconds: number
    limit: number
    remaining: number
    reset: number
  }

export type SignalActionResponse =
  | {
    ok: true
    status: 200
    runId: string
  }
  | {
    ok: false
    status: 401
    error: string
  }

/**
 * Submit a Twitch unban appeal into the 14-stage moderation pipeline.
 * Requires Clerk auth (401) and enforces the 3 req/min Upstash sliding window
 * (429) before emitting `appeal/vet.requested`.
 */
export const submitAppeal = createServerFn({ method: 'POST' })
  .validator((input: unknown) => submitAppealSchema.parse(input))
  .handler(async ({ data }): Promise<SubmitAppealResponse> => {
    const authResult = await requireAuth()
    if (!authResult.ok) {
      setResponseStatus(401)
      return authResult
    }

    const rl = await checkRateLimit(authResult.userId, getClientIp())
    if (!rl.success) {
      setResponseStatus(429)
      setResponseHeader('Retry-After', String(rl.retryAfterSeconds))
      return {
        ok: false,
        status: 429,
        error: `Rate limit exceeded: at most ${rl.limit} unban appeals may be filed per minute. Please wait ${rl.retryAfterSeconds}s and try again.`,
        retryAfterSeconds: rl.retryAfterSeconds,
        limit: rl.limit,
        remaining: rl.remaining,
        reset: rl.reset,
      }
    }

    const appealRequest: AppealRequest = {
      runId: data.runId ?? crypto.randomUUID(),
      username: data.username,
      banReason: data.banReason,
      appealText: data.appealText,
      priority: data.priority,
      userId: authResult.userId,
    }

    initRun(appealRequest.runId, {
      username: appealRequest.username,
      banReason: appealRequest.banReason,
      appealText: appealRequest.appealText,
      priority: appealRequest.priority,
    })

    await inngest.send({
      name: 'appeal/vet.requested',
      data: appealRequest,
    })

    return {
      ok: true,
      status: 200,
      request: appealRequest,
      rateLimit: {
        limit: rl.limit,
        remaining: rl.remaining,
        reset: rl.reset,
      },
    }
  })

/**
 * Emit `appeal.mod_decision` to unblock the human-mod wait-for-event step.
 */
export const sendModDecision = createServerFn({ method: 'POST' })
  .validator((input: unknown) => modDecisionSchema.parse(input))
  .handler(async ({ data }): Promise<SignalActionResponse> => {
    const authResult = await requireAuth()
    if (!authResult.ok) {
      setResponseStatus(401)
      return authResult
    }

    await inngest.send({
      name: 'appeal.mod_decision',
      data: {
        runId: data.runId,
        userId: authResult.userId,
        approved: data.approved,
        notes: data.notes,
      },
    })

    return {
      ok: true,
      status: 200,
      runId: data.runId,
    }
  })

/**
 * Emit `appeal.abort` to withdraw/cancel an appeal during the 15s cool-down.
 */
export const sendAbort = createServerFn({ method: 'POST' })
  .validator((input: unknown) => abortSchema.parse(input))
  .handler(async ({ data }): Promise<SignalActionResponse> => {
    const authResult = await requireAuth()
    if (!authResult.ok) {
      setResponseStatus(401)
      return authResult
    }

    await inngest.send({
      name: 'appeal.abort',
      data: {
        runId: data.runId,
        userId: authResult.userId,
        reason: data.reason,
      },
    })

    updateNode(data.runId, 'sleep', 'failed', {
      aborted: true,
      abortedBy: authResult.userId,
      reason: data.reason ?? 'Appeal withdrawn during cool-down.',
    })
    setRunStatus(data.runId, 'aborted')
    appendAudit(
      data.runId,
      'abort',
      `Appeal withdrawn by ${authResult.userId}.`,
      'sleep',
    )

    return {
      ok: true,
      status: 200,
      runId: data.runId,
    }
  })
