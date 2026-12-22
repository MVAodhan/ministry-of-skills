import { auth } from '@clerk/tanstack-react-start/server'
import { getRequestHeader, getRequestIP } from '@tanstack/react-start/server'
import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'

export type AuthGuardResult =
  | { ok: true; userId: string }
  | { ok: false; status: 401; error: string }

export interface RateLimitResult {
  success: boolean
  limit: number
  remaining: number
  /** Unix timestamp in milliseconds when the sliding window resets. */
  reset: number
  /** Whole seconds until the caller may retry (0 when allowed). */
  retryAfterSeconds: number
  /** Key used for the Upstash sliding window (`userId`, falling back to IP). */
  key: string
}

let ratelimiter: Ratelimit | null = null

/**
 * Lazily construct the Upstash sliding-window limiter (3 requests / minute)
 * so importing this module during build/SSR does not fail if Upstash env vars
 * are absent at build time.
 *
 * Upstash stores rate-limit counters only — never appeal content.
 */
function getRatelimiter(): Ratelimit {
  if (!ratelimiter) {
    ratelimiter = new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(3, '1 m'),
      prefix: 'ministry:vet:rl',
      analytics: false,
    })
  }
  return ratelimiter
}

/**
 * Verify the active Clerk session via `auth()`.
 * Returns `{ ok: false, status: 401, error }` when unauthenticated.
 */
export async function requireAuth(): Promise<AuthGuardResult> {
  const { userId } = await auth()
  if (!userId) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized: please sign in to access the Ministry of Unbans.',
    }
  }
  return { ok: true, userId }
}

/**
 * Best-effort client IP extraction for rate-limit fallback when `userId` is
 * unavailable.
 */
export function getClientIp(): string | undefined {
  const ip = getRequestIP({ xForwardedFor: true })
  if (ip) return ip

  const forwarded = getRequestHeader('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }

  return getRequestHeader('x-real-ip')?.trim() || undefined
}

/**
 * Business-layer sliding-window rate limit: 3 requests / minute per `userId`
 * (falling back to client `ip`).
 */
export async function checkRateLimit(
  userId: string | null | undefined,
  ip?: string | null,
): Promise<RateLimitResult> {
  const key = userId?.trim() || ip?.trim() || 'anonymous'
  const result = await getRatelimiter().limit(key)
  const retryAfterSeconds = result.success
    ? 0
    : Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))

  return {
    success: result.success,
    limit: result.limit,
    remaining: result.remaining,
    reset: result.reset,
    retryAfterSeconds,
    key,
  }
}
