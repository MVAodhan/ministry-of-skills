/**
 * Wire types for the HTTP service that runs inside the Sprite (PLAN.md Phase 2).
 * See docs/CONTRACTS.md §4 — code here is authoritative.
 */

import type { FileNode, Finding, ScanType } from './scan'

/** `POST /checkpoint` — snapshot the sandbox working tree. No request body. */
export interface SpriteCheckpointResponse {
  checkpointId: string
}

/** `POST /inspect` — shallow-clone `repoUrl` into a temp dir and list files. */
export interface SpriteInspectRequest {
  repoUrl: string
}

/** Wire response of `POST /inspect`. */
export interface SpriteInspectTreeResponse {
  tree: FileNode[]
}

/** `POST /scan` — run one lightweight static scan over the cloned repo. */
export interface SpriteScanRequest {
  scanType: ScanType
}

/** Wire response of `POST /scan`: a bare JSON array, one scan type per call. */
export type SpriteScanResponse = Finding[]

/** `POST /rollback` — restore the snapshot created by `/checkpoint`. */
export interface SpriteRollbackRequest {
  checkpointId: string
}

/**
 * Wire response of `POST /rollback`. Proposed in Phase 0; the Phase 2 owner
 * confirms or bumps it in docs/CONTRACTS.md.
 */
export interface SpriteRollbackResponse {
  checkpointId: string
  restored: boolean
}

/** Body of every non-2xx Sprite response. */
export interface SpriteErrorResponse {
  error: string
}
