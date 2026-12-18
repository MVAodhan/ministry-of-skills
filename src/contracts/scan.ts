/**
 * Contracts for the Sprite inspection/scanning payloads.
 * See docs/CONTRACTS.md — code here is authoritative.
 */

/** The three lightweight static scans run inside the Sprite (PLAN.md Phase 2). */
export type ScanType = 'secrets' | 'deps' | 'injection'

export type Severity = 'low' | 'medium' | 'high' | 'critical'

/**
 * A single scan hit.
 *
 * Prompt-injection rule (PLAN.md §0): a `Finding` must never carry raw
 * SKILL.md content. `message` is a human-readable description and `evidence`
 * is a redacted, length-capped excerpt — for `injection` findings, evidence is
 * the matched pattern name, not the surrounding text.
 */
export interface Finding {
  /** Stable within a scan, e.g. `secrets:src/.env:3`. */
  id: string
  scanType: ScanType
  /** Rule that matched, e.g. `aws-access-key-id`, `known-bad-dep`. */
  rule: string
  /** Repo-relative path. */
  file: string
  /** 1-based line number, when the scan can determine one. */
  line?: number
  message: string
  severity: Severity
  /** Redacted excerpt, capped at 120 characters. Omit rather than leak content. */
  evidence?: string
}

export interface ScanResult {
  secrets: Finding[]
  deps: Finding[]
  injection: Finding[]
}

/** One entry in the cloned repo's file tree. */
export interface FileNode {
  /** Repo-relative path, e.g. `src/index.ts`. */
  path: string
  name: string
  type: 'file' | 'dir'
  /** Bytes; files only. */
  size?: number
  /** Directories only. */
  children?: FileNode[]
  /**
   * Highest severity of the findings in this file, for the per-file risk badge
   * (PLAN.md Phase 6.2). Omitted when the file has no findings.
   */
  risk?: Severity
}

/**
 * What the `spriteInspection` sub-workflow returns (PLAN.md Phase 3.1): the
 * `/inspect` tree composed with the `/scan` findings. This is *not* the wire
 * response of a single Sprite endpoint — see `sprite.ts` for those.
 */
export interface SpriteInspectResponse {
  tree: FileNode[]
  scan: ScanResult
}
