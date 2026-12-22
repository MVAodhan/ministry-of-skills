/**
 * Contracts for deterministic Twitch unban appeal checks.
 */

export type CheckCategory = 'effort' | 'safety' | 'accountability'

export type Severity = 'low' | 'medium' | 'high' | 'critical'

export interface Finding {
  id: string
  category: CheckCategory
  rule: string
  label: string
  message: string
  severity: Severity
  /** Positive signal (e.g. sincere apology) vs risk flag. */
  positive?: boolean
}

export interface AppealCheckResult {
  effort: Finding[]
  safety: Finding[]
  accountability: Finding[]
}

export interface AppealReviewResponse {
  wordCount: number
  charCount: number
  checks: AppealCheckResult
}
