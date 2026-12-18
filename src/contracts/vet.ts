/**
 * Contracts for the vetting request and the per-node run state.
 * See docs/CONTRACTS.md — code here is authoritative.
 */

/**
 * Payload of the `skill/vet.requested` event (PLAN.md Phase 3.1) and the input
 * to `submitVetRequest` (PLAN.md Phase 1.1).
 */
export interface VetRequest {
  /** Client-generated id used to poll `/api/status/$runId`. */
  runId: string
  /** Public GitHub repo URL to inspect. */
  repoUrl: string
  /** When true, bypass the batch queue (PLAN.md Phase 4, primitive 10). */
  priority: boolean
  /** Clerk user id of the requester. */
  userId: string
}

/** Node state rendered on the React Flow canvas (PLAN.md Phase 6.1). */
export type PrimitiveStatus =
  | 'idle'
  | 'running'
  | 'sleeping'
  | 'waiting'
  | 'failed'
  | 'completed'

/**
 * State of one of the 14 canvas nodes.
 *
 * `payload` is the step's real output/log shown in the node drawer. It must
 * never contain raw SKILL.md content (PLAN.md §0 prompt-injection rule).
 */
export interface PrimitiveState {
  id: string
  status: PrimitiveStatus
  payload?: unknown
}
