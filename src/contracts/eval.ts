/**
 * Contracts for the Head Mod LLM evaluation step and final Unban Decree.
 */

export type Verdict = 'UNBANNED' | 'STAY_BANNED'

/**
 * Structured output of `evaluateAppeal`, produced by OpenRouter or the
 * deterministic rule-based fallback.
 *
 * All scores are integers 0–100 (higher is better on all five axes).
 */
export interface EvalVerdict {
  sincerity_score: number
  accountability_score: number
  safety_score: number
  community_fit_score: number
  clarity_score: number
  summary: string
  verdict: Verdict
  reasoning: string
}

/**
 * Official Mod Decree issued by the final `certify` step.
 * `hash` is sha256 of the check JSON plus the verdict; `timestamp` is ISO 8601.
 */
export interface Certificate {
  hash: string
  timestamp: string
  verdict: Verdict
}
