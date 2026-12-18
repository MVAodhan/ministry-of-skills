/**
 * Contracts for the agent-eval step and the certificate it issues.
 * See docs/CONTRACTS.md — code here is authoritative.
 */

export type Verdict = 'APPROVED' | 'QUARANTINED'

/**
 * Structured output of `evaluateSkill` (PLAN.md Phase 5), produced by the
 * OpenRouter judge or by the deterministic rule-based fallback.
 *
 * All scores are integers 0–100. `safety_score` and `clarity_score` are
 * "higher is better"; `injection_risk`, `network_risk` and `dependency_risk`
 * are "higher is worse".
 */
export interface EvalVerdict {
  safety_score: number
  injection_risk: number
  network_risk: number
  dependency_risk: number
  clarity_score: number
  summary: string
  verdict: Verdict
  reasoning: string
}

/**
 * Certificate issued by the final `agent-evals` step (PLAN.md Phase 5).
 * `hash` is sha256 of the scan JSON plus the verdict; `timestamp` is ISO 8601.
 */
export interface Certificate {
  hash: string
  timestamp: string
  verdict: Verdict
}
