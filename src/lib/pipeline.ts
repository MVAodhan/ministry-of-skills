import { useEffect, useState } from 'react'
import {
  BrainCircuit,
  Crown,
  FileText,
  Gauge,
  GitFork,
  Hourglass,
  KeyRound,
  Layers,
  Moon,
  Stamp,
  Timer,
  UserCheck,
  Users,
  Workflow,
  type LucideIcon,
} from 'lucide-react'

import {
  PRIMITIVE_NODE_IDS,
  type PrimitiveNodeId,
  type PrimitiveState,
  type PrimitiveStatus,
  type RunOverallStatus,
} from '../contracts/vet'

export interface PipelinePhase {
  title: string
  summary: string
  nodeIds: PrimitiveNodeId[]
}

export const PIPELINE_PHASES: PipelinePhase[] = [
  {
    title: 'Intake',
    summary: 'Calm the spam, sort the queue',
    nodeIds: ['appeal-intake', 'debounce', 'priority', 'batching'],
  },
  {
    title: 'Dispatch',
    summary: 'Take turns, at a steady pace',
    nodeIds: ['concurrency-key', 'invoke-review', 'throttle'],
  },
  {
    title: 'Committee',
    summary: 'Three checks at once, then a hard gate',
    nodeIds: ['mod-committee', 'fan-out', 'fail-fast'],
  },
  {
    title: 'Judgement',
    summary: 'Cool down, human call, final decree',
    nodeIds: ['sleep', 'wait-for-event', 'agent-evals', 'certificate'],
  },
]

export interface StageMeta {
  label: string
  primitive: string
  config: string
  /** Headline while the stage is active. */
  now: string
  /** Plain-language explanation of the stage. */
  what: string
  icon: LucideIcon
  /** Longest time this stage waits before moving on. */
  windowMs?: number
  failedLabel?: string
}

export const STAGE_META: Record<PrimitiveNodeId, StageMeta> = {
  'appeal-intake': {
    label: 'Appeal Filed',
    primitive: 'Event trigger',
    config: 'appeal/vet.requested',
    now: 'Filing the appeal',
    what: 'The form sends an event, which starts the workflow.',
    icon: FileText,
  },
  debounce: {
    label: 'Anti-Spam Pause',
    primitive: 'Debounce',
    config: '5s per viewer',
    now: 'Checking for repeat submissions',
    what: 'Waits 5 seconds of quiet, so repeat clicks from one viewer collapse into the latest appeal.',
    icon: Timer,
    windowMs: 5_000,
  },
  priority: {
    label: 'VIP Check',
    primitive: 'Priority',
    config: 'VIP gets +120',
    now: 'Checking for VIP priority',
    what: 'VIP and mistaken-ban appeals skip the batch window and get a priority boost.',
    icon: Crown,
  },
  batching: {
    label: 'Batch Window',
    primitive: 'Batching',
    config: '3 appeals or 20s',
    now: 'Waiting for the batch to fill',
    what: 'Standard appeals are grouped and released together after 3 arrive or 20 seconds pass.',
    icon: Layers,
    windowMs: 20_000,
  },
  'concurrency-key': {
    label: 'Viewer Slot',
    primitive: 'Concurrency Key',
    config: '1 step per viewer',
    now: 'Waiting for this viewer’s slot',
    what: 'Only one step per viewer executes at a time. Paused appeals give up the slot.',
    icon: KeyRound,
  },
  'invoke-review': {
    label: 'Call Committee',
    primitive: 'Invoke',
    config: 'step.invoke',
    now: 'Calling the mod sub-committee',
    what: 'The main workflow calls a second workflow and waits for its answer.',
    icon: Workflow,
  },
  throttle: {
    label: 'Pace Control',
    primitive: 'Throttling',
    config: '5 per minute',
    now: 'Waiting for the committee to be free',
    what: 'The committee starts at most 5 reviews per minute. Extra reviews wait their turn.',
    icon: Gauge,
  },
  'mod-committee': {
    label: 'Mod Committee',
    primitive: 'Invoked workflow',
    config: 'child run',
    now: 'The committee is in session',
    what: 'The invoked workflow reads the appeal and runs its checks.',
    icon: Users,
  },
  'fan-out': {
    label: 'Parallel Checks',
    primitive: 'Fan-out',
    config: '3 at once',
    now: 'Running three checks at once',
    what: 'Effort, safety, and accountability are checked at the same time.',
    icon: GitFork,
  },
  'fail-fast': {
    label: 'Red Flag Gate',
    primitive: 'Fail Fast',
    config: '1 critical or 2 high',
    now: 'Looking for deal-breakers',
    what: 'One critical flag or two high flags deny the appeal immediately and skip the remaining review.',
    icon: Hourglass,
    failedLabel: 'Tripped',
  },
  sleep: {
    label: 'Cool-Down',
    primitive: 'Sleep & Cancel',
    config: '15s, cancellable',
    now: 'Everyone is cooling down',
    what: 'The run sleeps for 15 seconds. Withdrawing the appeal cancels it.',
    icon: Moon,
    windowMs: 15_000,
    failedLabel: 'Withdrawn',
  },
  'wait-for-event': {
    label: 'Human Sign-Off',
    primitive: 'Wait for Event',
    config: '2m timeout',
    now: 'Your decision is needed',
    what: 'The run pauses until a moderator approves or denies. After 2 minutes with no answer, the ban stays.',
    icon: UserCheck,
    windowMs: 120_000,
    failedLabel: 'Not approved',
  },
  'agent-evals': {
    label: 'Head Mod AI',
    primitive: 'Agent Evals',
    config: '5 scores',
    now: 'The Head Mod is deliberating',
    what: 'An AI judge scores the check results on five axes and gives the final ruling.',
    icon: BrainCircuit,
  },
  certificate: {
    label: 'Official Decree',
    primitive: 'Durable Steps',
    config: 'SHA-256 stamp',
    now: 'Stamping the decree',
    what: 'The final ruling is hashed and stamped in a durable step.',
    icon: Stamp,
    failedLabel: 'Stay banned',
  },
}

export type StageDisplayStatus = PrimitiveStatus | 'skipped' | 'bypassed'

export function isActiveStatus(status: string): boolean {
  return status === 'running' || status === 'sleeping' || status === 'waiting'
}

export function isTerminalRun(status: RunOverallStatus): boolean {
  return (
    status === 'completed' ||
    status === 'denied' ||
    status === 'aborted' ||
    status === 'failed'
  )
}

export function getStageStatus(
  state: PrimitiveState | undefined,
  runStatus: RunOverallStatus,
): StageDisplayStatus {
  if (!state) return 'idle'
  const payload = state.payload
  if (
    payload &&
    typeof payload === 'object' &&
    'bypassed' in payload &&
    payload.bypassed === true
  ) {
    return 'bypassed'
  }
  if (state.status === 'idle' && isTerminalRun(runStatus)) return 'skipped'
  return state.status
}

const STATUS_LABELS: Record<StageDisplayStatus, string> = {
  idle: 'Up next',
  running: 'Running',
  sleeping: 'Sleeping',
  waiting: 'Needs you',
  failed: 'Failed',
  completed: 'Done',
  skipped: 'Skipped',
  bypassed: 'Bypassed',
}

export function getStatusLabel(
  id: PrimitiveNodeId,
  status: StageDisplayStatus,
): string {
  return status === 'failed'
    ? (STAGE_META[id].failedLabel ?? STATUS_LABELS.failed)
    : STATUS_LABELS[status]
}

/** The furthest active stage; a parent stays active while its child runs. */
export function getActiveStage(
  nodes: PrimitiveState[],
): { id: PrimitiveNodeId; state: PrimitiveState } | null {
  for (let i = PRIMITIVE_NODE_IDS.length - 1; i >= 0; i--) {
    const id = PRIMITIVE_NODE_IDS[i]
    const state = nodes.find((n) => n.id === id)
    if (state && isActiveStatus(state.status)) return { id, state }
  }
  return null
}

export function getStageElapsedMs(
  state: PrimitiveState | undefined,
  now: number,
): number | null {
  if (!state?.startedAt) return null
  const end = state.finishedAt ? Date.parse(state.finishedAt) : now
  return Math.max(0, end - Date.parse(state.startedAt))
}

export function formatDuration(ms: number): string {
  if (ms < 1_000) return '<1s'
  if (ms < 10_000) return `${(ms / 1_000).toFixed(1)}s`
  const seconds = Math.round(ms / 1_000)
  if (seconds < 60) return `${seconds}s`
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`
}

/** Current time, ticking only while `active`. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    setNow(Date.now())
    if (!active) return
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [active])
  return now
}
