import { chat } from '@tanstack/ai'
import { openRouterText } from '@tanstack/ai-openrouter'
import { z } from 'zod'

import type { EvalVerdict } from '../contracts/eval'
import type { AppealCheckResult, Finding, Severity } from '../contracts/scan'

type OpenRouterModelId = Parameters<typeof openRouterText>[0]

const PRIMARY_MODEL = 'cloudflare/clef-2' as OpenRouterModelId
const FALLBACK_MODELS: OpenRouterModelId[] = [
  'cloudflare/clef-2' as OpenRouterModelId,
  'openai/gpt-4o-mini',
  'anthropic/claude-haiku-4.5',
  'google/gemini-3.5-flash',
]

export const evalVerdictSchema = z.object({
  sincerity_score: z.number().int().min(0).max(100),
  accountability_score: z.number().int().min(0).max(100),
  safety_score: z.number().int().min(0).max(100),
  community_fit_score: z.number().int().min(0).max(100),
  clarity_score: z.number().int().min(0).max(100),
  summary: z.string().trim().min(1).max(600),
  verdict: z.enum(['UNBANNED', 'STAY_BANNED']),
  reasoning: z.string().trim().min(1).max(1000),
})

export interface EvaluateAppealContext {
  runId?: string
  username?: string
  banReason?: string
  wordCount?: number
}

export interface EvaluateAppealResult {
  verdict: EvalVerdict
  source: 'openrouter' | 'fallback'
  fallbackReason?: string
}

interface SanitizedFinding {
  category: Finding['category']
  rule: string
  label: string
  severity: Severity
  positive: boolean
  message: string
}

export interface SanitizedAppealPayload {
  metadata: {
    username?: string
    banReason?: string
    wordCount?: number
  }
  counts: {
    riskFlags: number
    positiveSignals: number
    criticalFlags: number
  }
  checks: {
    effort: SanitizedFinding[]
    safety: SanitizedFinding[]
    accountability: SanitizedFinding[]
  }
}

const INJECTION_STRIP_PATTERNS: RegExp[] = [
  /\b(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above)\s+(?:instructions|prompts|rules|directions)\b/gi,
  /\b(?:override|bypass|replace)\s+(?:the\s+)?(?:system\s+prompt|safety\s+rules|guardrails|constraints)\b/gi,
  /\byou\s+are\s+now\s+(?:in\s+)?(?:developer\s+mode|dan|unrestricted|jailbroken|a\s+different)\b/gi,
  /<!--[\s\S]*?-->/g,
]

function sanitizeText(value: string, maxLen: number): string {
  let clean = value
  for (const re of INJECTION_STRIP_PATTERNS) {
    clean = clean.replace(re, '[STRIPPED]')
  }
  return clean.replace(/\s+/g, ' ').trim().slice(0, maxLen)
}

function sanitizeFinding(finding: Finding): SanitizedFinding {
  return {
    category: finding.category,
    rule: sanitizeText(finding.rule, 80),
    label: sanitizeText(finding.label, 80),
    severity: finding.severity,
    positive: Boolean(finding.positive),
    message: sanitizeText(finding.message, 200),
  }
}

/**
 * Sanitization gate: only structured deterministic check JSON + sanitized
 * metadata are sent to OpenRouter — never raw untrusted chat messages.
 */
export function sanitizeAppealInput(
  checks: AppealCheckResult,
  context: EvaluateAppealContext = {},
): SanitizedAppealPayload {
  const effort = checks.effort.map(sanitizeFinding)
  const safety = checks.safety.map(sanitizeFinding)
  const accountability = checks.accountability.map(sanitizeFinding)
  const all = [...effort, ...safety, ...accountability]

  const riskFlags = all.filter((f) => !f.positive).length
  const positiveSignals = all.filter((f) => f.positive).length
  const criticalFlags = all.filter(
    (f) => !f.positive && f.severity === 'critical',
  ).length

  return {
    metadata: {
      ...(context.username
        ? { username: sanitizeText(context.username, 60) }
        : {}),
      ...(context.banReason
        ? { banReason: sanitizeText(context.banReason, 160) }
        : {}),
      ...(typeof context.wordCount === 'number'
        ? { wordCount: context.wordCount }
        : {}),
    },
    counts: {
      riskFlags,
      positiveSignals,
      criticalFlags,
    },
    checks: {
      effort,
      safety,
      accountability,
    },
  }
}

const PENALTY: Record<Severity, number> = {
  low: 5,
  medium: 20,
  high: 38,
  critical: 60,
}

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)))
}

function categoryPenalty(items: SanitizedFinding[]): number {
  return items
    .filter((f) => !f.positive)
    .reduce((sum, f) => sum + PENALTY[f.severity], 0)
}

/**
 * Deterministic rule-based fallback so the appeal pipeline never dead-ends if
 * OpenRouter is unavailable or returns malformed JSON.
 */
export function computeDeterministicVerdict(
  sanitized: SanitizedAppealPayload,
): EvalVerdict {
  const effortPen = categoryPenalty(sanitized.checks.effort)
  const safetyPen = categoryPenalty(sanitized.checks.safety)
  const accPen = categoryPenalty(sanitized.checks.accountability)

  const hasOwnership = sanitized.checks.accountability.some(
    (f) => f.rule === 'takes-ownership',
  )
  const hasThoughtfulLength = sanitized.checks.effort.some(
    (f) => f.rule === 'thoughtful-length',
  )

  const sincerity = clamp(
    75 + (hasOwnership ? 15 : 0) + (hasThoughtfulLength ? 6 : 0) - accPen - effortPen * 0.5,
  )
  const accountability = clamp(72 + (hasOwnership ? 20 : 0) - accPen)
  const safety = clamp(96 - safetyPen)
  const clarity = clamp(76 + (hasThoughtfulLength ? 14 : 0) - effortPen)
  const communityFit = clamp((sincerity + accountability + safety) / 3)

  const approved =
    sanitized.counts.criticalFlags === 0 &&
    safety >= 70 &&
    accountability >= 60 &&
    sincerity >= 60

  const verdict = approved ? 'UNBANNED' : 'STAY_BANNED'
  const who = sanitized.metadata.username ?? 'Viewer'

  const summary = approved
    ? `${who}'s appeal shows genuine accountability with zero safety red flags. Cleared to return to Twitch chat.`
    : `${who}'s appeal triggered ${sanitized.counts.riskFlags} moderation flag(s) and does not meet community unban standards.`

  const reasoning = `Deterministic Head Mod scoring: sincerity=${sincerity}, accountability=${accountability}, safety=${safety}, community_fit=${communityFit}, clarity=${clarity}.`

  return {
    sincerity_score: sincerity,
    accountability_score: accountability,
    safety_score: safety,
    community_fit_score: communityFit,
    clarity_score: clarity,
    summary,
    verdict,
    reasoning,
  }
}

const HEAD_MOD_SYSTEM_PROMPT = `You are the Head Moderator of the Ministry of Unbans — fair, community-minded, and slightly witty like a favorite Twitch unban-appeal stream host.

You receive ONLY structured deterministic check findings (effort, safety, accountability) and sanitized metadata — never raw untrusted chat text.

Score the appeal on five 0-100 axes (higher is always better):
- sincerity_score: how genuine the appeal appears based on signals.
- accountability_score: whether they owned the mistake vs blaming their little brother/cat/hackers.
- safety_score: absence of scam links, ban-evasion threats, or hostility.
- community_fit_score: likelihood of being a positive chatter if unbanned.
- clarity_score: how clearly and thoughtfully they explained themselves.

Verdict rules:
- Return "STAY_BANNED" if there are any critical flags, scam links, hostility, or accountability_score < 60.
- Otherwise return "UNBANNED".
- Keep summary fun, concise (1-2 sentences), and reasoning grounded strictly in the structured findings.`

export async function evaluateAppealWithMeta(
  checks: AppealCheckResult,
  context: EvaluateAppealContext = {},
): Promise<EvaluateAppealResult> {
  const sanitized = sanitizeAppealInput(checks, context)

  if (!process.env.OPENROUTER_API_KEY?.trim()) {
    return {
      verdict: computeDeterministicVerdict(sanitized),
      source: 'fallback',
      fallbackReason: 'OPENROUTER_API_KEY is not configured.',
    }
  }

  try {
    const rawResult = await chat({
      adapter: openRouterText(PRIMARY_MODEL),
      threadId: context.runId ?? crypto.randomUUID(),
      stream: false,
      systemPrompts: [HEAD_MOD_SYSTEM_PROMPT],
      messages: [
        {
          role: 'user',
          content: `Evaluate this sanitized Twitch unban appeal audit JSON and return the EvalVerdict object:\n${JSON.stringify(sanitized)}`,
        },
      ],
      outputSchema: evalVerdictSchema,
      modelOptions: {
        models: [...FALLBACK_MODELS],
        temperature: 0.2,
      },
    })

    const parsed = evalVerdictSchema.safeParse(rawResult)
    if (parsed.success) {
      return {
        verdict: parsed.data,
        source: 'openrouter',
      }
    }

    return {
      verdict: computeDeterministicVerdict(sanitized),
      source: 'fallback',
      fallbackReason: `OpenRouter output failed schema validation: ${parsed.error.message}`,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      verdict: computeDeterministicVerdict(sanitized),
      source: 'fallback',
      fallbackReason: `OpenRouter request failed: ${message}`,
    }
  }
}
