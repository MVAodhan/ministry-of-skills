import type { Certificate, EvalVerdict } from '../contracts/eval'
import type { AppealReviewResponse } from '../contracts/scan'
import {
  PRIMITIVE_NODE_IDS,
  type AuditLogEntry,
  type PrimitiveNodeId,
  type PrimitiveState,
  type PrimitiveStatus,
  type RunOverallStatus,
  type RunStatusResponse,
} from '../contracts/vet'

const MAX_RUNS = 50

const globalForRuns = globalThis as unknown as {
  __ministryRunStore?: Map<string, RunStatusResponse>
}

function getStore(): Map<string, RunStatusResponse> {
  if (!globalForRuns.__ministryRunStore) {
    globalForRuns.__ministryRunStore = new Map()
  }
  return globalForRuns.__ministryRunStore
}

function createInitialNodes(): PrimitiveState[] {
  return PRIMITIVE_NODE_IDS.map((id) => ({ id, status: 'idle' }))
}

function ensureRun(runId: string): RunStatusResponse {
  const store = getStore()
  let run = store.get(runId)
  if (!run) {
    if (store.size >= MAX_RUNS) {
      const oldestKey = store.keys().next().value
      if (oldestKey) store.delete(oldestKey)
    }
    run = {
      runId,
      status: 'idle',
      nodes: createInitialNodes(),
      auditLog: [],
      updatedAt: new Date().toISOString(),
    }
    store.set(runId, run)
  }
  return run
}

export function initRun(
  runId: string,
  meta: {
    username: string
    banReason: string
    appealText: string
    priority: boolean
  },
): RunStatusResponse {
  const store = getStore()
  // Intake calls this again after the debounce; keep the original timings.
  const existing = store.get(runId)
  if (existing?.username) return existing

  if (store.size >= MAX_RUNS && !store.has(runId)) {
    const oldestKey = store.keys().next().value
    if (oldestKey) store.delete(oldestKey)
  }

  const now = new Date().toISOString()
  const nodes = createInitialNodes().map((node): PrimitiveState => {
    if (node.id === 'appeal-intake') {
      return {
        ...node,
        status: 'completed',
        startedAt: now,
        finishedAt: now,
        payload: {
          username: meta.username,
          banReason: meta.banReason,
          priority: meta.priority,
        },
      }
    }
    if (node.id === 'debounce') {
      return { ...node, status: 'running', startedAt: now }
    }
    return node
  })

  const run: RunStatusResponse = {
    runId,
    status: 'running',
    username: meta.username,
    banReason: meta.banReason,
    appealText: meta.appealText,
    priority: meta.priority,
    nodes,
    auditLog: [
      {
        timestamp: now,
        step: 'submit',
        nodeId: 'appeal-intake',
        message: `Filed unban appeal for @${meta.username} (priority=${String(meta.priority)}).`,
      },
    ],
    updatedAt: now,
  }

  store.set(runId, run)
  return run
}

export function setRunFailFastReason(runId: string, reason: string): void {
  const run = ensureRun(runId)
  run.failFastReason = reason
  run.updatedAt = new Date().toISOString()
}

export function updateNode(
  runId: string,
  nodeId: PrimitiveNodeId,
  status: PrimitiveStatus,
  payload?: unknown,
): void {
  const run = ensureRun(runId)
  const target = run.nodes.find((n) => n.id === nodeId)
  if (target) {
    const now = new Date().toISOString()
    target.status = status
    if (status !== 'idle') target.startedAt ??= now
    if (status === 'completed' || status === 'failed') {
      target.finishedAt ??= now
    }
    if (payload !== undefined) {
      target.payload = payload
    }
  }
  run.updatedAt = new Date().toISOString()
}

export function setRunStatus(runId: string, status: RunOverallStatus): void {
  const run = ensureRun(runId)
  run.status = status
  run.updatedAt = new Date().toISOString()
}

export function appendAudit(
  runId: string,
  step: string,
  message: string,
  nodeId?: PrimitiveNodeId,
): void {
  const run = ensureRun(runId)
  const entry: AuditLogEntry = {
    timestamp: new Date().toISOString(),
    step,
    message,
    ...(nodeId ? { nodeId } : {}),
  }
  run.auditLog.push(entry)
  run.updatedAt = entry.timestamp
}

export function setRunReview(
  runId: string,
  review: AppealReviewResponse,
): void {
  const run = ensureRun(runId)
  run.review = review
  run.updatedAt = new Date().toISOString()
}

export function setRunVerdict(
  runId: string,
  verdict: EvalVerdict | undefined,
  certificate: Certificate,
): void {
  const run = ensureRun(runId)
  if (verdict) {
    run.verdict = verdict
  }
  run.certificate = certificate
  run.updatedAt = new Date().toISOString()
}

export function getRunStatus(runId: string): RunStatusResponse {
  const existing = getStore().get(runId)
  if (existing) return existing
  return {
    runId,
    status: 'idle',
    nodes: createInitialNodes(),
    auditLog: [],
  }
}
