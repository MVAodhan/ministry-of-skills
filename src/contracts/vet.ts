import type { Certificate, EvalVerdict } from './eval'
import type { AppealReviewResponse } from './scan'

/**
 * Payload of `appeal/vet.requested` and input to `submitAppeal`.
 */
export interface AppealRequest {
  /** Client-generated id used to poll `/api/status/$runId`. */
  runId: string
  /** Twitch / community username submitting the appeal. */
  username: string
  /** Short description of why the user was banned. */
  banReason: string
  /** The viewer's unban appeal message. */
  appealText: string
  /** When true, bypass the 20s mod batch queue (VIP / mistaken ban). */
  priority: boolean
  /** Clerk user id of the logged-in requester/judge. */
  userId: string
}

/** Node state rendered on the React Flow canvas. */
export type PrimitiveStatus =
  | 'idle'
  | 'running'
  | 'sleeping'
  | 'waiting'
  | 'failed'
  | 'completed'

export interface PrimitiveState {
  id: string
  status: PrimitiveStatus
  payload?: unknown
  /** ISO time the stage first became active. */
  startedAt?: string
  /** ISO time the stage completed or failed. */
  finishedAt?: string
}

/**
 * Canonical IDs for the 14 React Flow canvas nodes in exact execution order.
 */
export const PRIMITIVE_NODE_IDS = [
  'appeal-intake',
  'debounce',
  'priority',
  'batching',
  'concurrency-key',
  'invoke-review',
  'throttle',
  'mod-committee',
  'fan-out',
  'fail-fast',
  'sleep',
  'wait-for-event',
  'agent-evals',
  'certificate',
] as const

export type PrimitiveNodeId = (typeof PRIMITIVE_NODE_IDS)[number]

export type RunOverallStatus =
  | 'idle'
  | 'running'
  | 'sleeping'
  | 'waiting'
  | 'failed'
  | 'completed'
  | 'denied'
  | 'aborted'

export interface AuditLogEntry {
  timestamp: string
  step: string
  message: string
  nodeId?: PrimitiveNodeId
}

/**
 * Response shape of `GET /api/status/$runId`.
 */
export interface RunStatusResponse {
  runId: string
  status: RunOverallStatus
  username?: string
  banReason?: string
  appealText?: string
  failFastReason?: string
  priority?: boolean
  nodes: PrimitiveState[]
  auditLog: AuditLogEntry[]
  review?: AppealReviewResponse
  verdict?: EvalVerdict
  certificate?: Certificate
  updatedAt?: string
}
