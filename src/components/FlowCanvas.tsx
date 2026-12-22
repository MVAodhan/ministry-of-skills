import { useMemo, useState } from 'react'
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { X } from 'lucide-react'

import type { AppealReviewResponse, CheckCategory } from '../contracts/scan'
import {
  PRIMITIVE_NODE_IDS,
  type AuditLogEntry,
  type PrimitiveNodeId,
  type PrimitiveState,
  type RunOverallStatus,
} from '../contracts/vet'
import {
  PIPELINE_PHASES,
  STAGE_META,
  formatDuration,
  getStageElapsedMs,
  getStageStatus,
  getStatusLabel,
  isActiveStatus,
  useNow,
  type StageDisplayStatus,
} from '../lib/pipeline'
import { Button } from './ui/button'

const NODE_WIDTH = 230
const NODE_HEIGHT = 92
const COLUMN_GAP = 96
const ROW_GAP = 28
const LANE_PADDING = 16
const LANE_HEADER = 64
const LANE_WIDTH = NODE_WIDTH + LANE_PADDING * 2
const LANE_HEIGHT =
  LANE_HEADER + NODE_HEIGHT * 4 + ROW_GAP * 3 + LANE_PADDING

const STATUS_STYLES: Record<
  StageDisplayStatus,
  { card: string; icon: string; text: string }
> = {
  idle: {
    card: 'border-white/10 bg-[#211a38]',
    icon: 'bg-white/5 text-white/50',
    text: 'text-white/50',
  },
  running: {
    card: 'border-violet-400 bg-[#33235f] shadow-[0_0_28px_rgba(167,139,250,0.45)]',
    icon: 'bg-violet-400 text-violet-950',
    text: 'text-violet-200',
  },
  sleeping: {
    card: 'border-sky-400 bg-[#16334f] shadow-[0_0_28px_rgba(56,189,248,0.4)]',
    icon: 'bg-sky-400 text-sky-950',
    text: 'text-sky-200',
  },
  waiting: {
    card: 'border-amber-400 bg-[#453214] shadow-[0_0_32px_rgba(251,191,36,0.5)]',
    icon: 'bg-amber-400 text-amber-950',
    text: 'text-amber-200',
  },
  failed: {
    card: 'border-rose-400/80 bg-[#431b30]',
    icon: 'bg-rose-400 text-rose-950',
    text: 'text-rose-200',
  },
  completed: {
    card: 'border-emerald-400/60 bg-[#17352f]',
    icon: 'bg-emerald-400 text-emerald-950',
    text: 'text-emerald-200',
  },
  skipped: {
    card: 'border-dashed border-white/10 bg-[#1b152e] opacity-50',
    icon: 'bg-white/5 text-white/40',
    text: 'text-white/50',
  },
  bypassed: {
    card: 'border-dashed border-white/25 bg-[#1f1934] opacity-75',
    icon: 'bg-white/10 text-white/60',
    text: 'text-white/60',
  },
}

const LEGEND = [
  { label: 'Running', dot: 'bg-violet-400' },
  { label: 'Sleeping', dot: 'bg-sky-400' },
  { label: 'Needs you', dot: 'bg-amber-400' },
  { label: 'Done', dot: 'bg-emerald-400' },
  { label: 'Denied', dot: 'bg-rose-400' },
]

const CHECKS: { key: CheckCategory; label: string }[] = [
  { key: 'effort', label: 'Effort' },
  { key: 'safety', label: 'Safety' },
  { key: 'accountability', label: 'Owns it' },
]

interface StageNodeData extends Record<string, unknown> {
  id: PrimitiveNodeId
  state?: PrimitiveState
  status: StageDisplayStatus
  selected: boolean
  review?: AppealReviewResponse
}

interface PhaseNodeData extends Record<string, unknown> {
  index: number
  title: string
  summary: string
}

type StageNode = Node<StageNodeData, 'stage'>
type PhaseNode = Node<PhaseNodeData, 'phase'>

function StageTiming({ id, state, status }: StageNodeData) {
  const active = isActiveStatus(status)
  const now = useNow(active)
  const elapsed = getStageElapsedMs(state, now)
  if (elapsed === null || status === 'bypassed') return null

  const windowMs = STAGE_META[id].windowMs
  if (active && windowMs !== undefined && elapsed < windowMs) {
    return <>{Math.ceil((windowMs - elapsed) / 1_000)}s left</>
  }
  return <>{formatDuration(elapsed)}</>
}

function StageNodeCard({ data }: NodeProps<StageNode>) {
  const meta = STAGE_META[data.id]
  const style = STATUS_STYLES[data.status]
  const Icon = meta.icon

  return (
    <div
      className={`flex h-full w-full cursor-pointer flex-col justify-between rounded-xl border p-3 text-white transition-all duration-500 hover:brightness-125 ${style.card} ${data.selected ? 'outline-2 outline-offset-3 outline-white' : ''
        }`}
    >
      <Handle id="left" type="target" position={Position.Left} />
      <Handle id="top" type="target" position={Position.Top} />
      <Handle id="right-in" type="target" position={Position.Right} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />

      <div className="flex items-center gap-2.5">
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors duration-500 ${style.icon}`}
        >
          <Icon className="size-4.5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{meta.label}</p>
          {data.id === 'fan-out' ? (
            <div className="mt-0.5 flex gap-1">
              {CHECKS.map(({ key, label }) => {
                const findings = data.review?.checks[key]
                const tone = !findings
                  ? 'bg-white/10 text-white/70'
                  : findings.some((f) => !f.positive)
                    ? 'bg-rose-400/25 text-rose-200'
                    : 'bg-emerald-400/25 text-emerald-200'
                return (
                  <span key={key} className={`rounded px-1 text-[10px] ${tone}`}>
                    {label}
                  </span>
                )
              })}
            </div>
          ) : (
            <p className="truncate text-[11px] text-white/60">
              {meta.primitive} · {meta.config}
            </p>
          )}
        </div>
      </div>

      <div
        className={`flex items-center justify-between text-[11px] font-medium ${style.text}`}
      >
        <span className="flex items-center gap-1.5">
          {isActiveStatus(data.status) && (
            <span className="size-1.5 rounded-full bg-current motion-safe:animate-ping" />
          )}
          {getStatusLabel(data.id, data.status)}
        </span>
        <span className="tabular-nums">
          <StageTiming {...data} />
        </span>
      </div>
    </div>
  )
}

function PhaseLane({ data }: NodeProps<PhaseNode>) {
  return (
    <div className="h-full w-full rounded-2xl border border-white/10 bg-white/[0.035] px-4 py-3 text-white">
      <p className="text-base font-bold">
        {data.index}. {data.title}
      </p>
      <p className="truncate text-xs text-white/55">{data.summary}</p>
    </div>
  )
}

const NODE_TYPES = { stage: StageNodeCard, phase: PhaseLane }

const PHASE_NODES: PhaseNode[] = PIPELINE_PHASES.map((phase, index) => ({
  id: `phase-${index}`,
  type: 'phase',
  position: { x: index * (LANE_WIDTH + COLUMN_GAP), y: 0 },
  width: LANE_WIDTH,
  height: LANE_HEIGHT,
  measured: { width: LANE_WIDTH, height: LANE_HEIGHT },
  draggable: false,
  selectable: false,
  focusable: false,
  zIndex: -1,
  data: { index: index + 1, title: phase.title, summary: phase.summary },
}))

interface Route {
  source: PrimitiveNodeId
  target: PrimitiveNodeId
  sourceHandle: 'right' | 'bottom'
  targetHandle: 'left' | 'top' | 'right-in'
  label?: string
}

const ROUTES: Route[] = [
  ...PIPELINE_PHASES.flatMap((phase, phaseIndex) =>
    phase.nodeIds.flatMap((source, row): Route[] => {
      const below = phase.nodeIds[row + 1]
      if (below) {
        return [
          { source, target: below, sourceHandle: 'bottom', targetHandle: 'top' },
        ]
      }
      const nextPhase = PIPELINE_PHASES[phaseIndex + 1]
      return nextPhase
        ? [
          {
            source,
            target: nextPhase.nodeIds[0],
            sourceHandle: 'right',
            targetHandle: 'left',
          },
        ]
        : []
    }),
  ),
  {
    source: 'priority',
    target: 'concurrency-key',
    sourceHandle: 'right',
    targetHandle: 'left',
    label: 'VIP bypass',
  },
  {
    source: 'fail-fast',
    target: 'certificate',
    sourceHandle: 'right',
    targetHandle: 'left',
    label: 'Auto-deny',
  },
  {
    source: 'wait-for-event',
    target: 'certificate',
    sourceHandle: 'right',
    targetHandle: 'right-in',
    label: 'Denied',
  },
]

function isRouteTaken(
  { source, target }: Route,
  statusOf: (id: PrimitiveNodeId) => StageDisplayStatus,
): boolean {
  const from = statusOf(source)
  const to = statusOf(target)
  if (to === 'idle' || to === 'skipped' || to === 'bypassed') return false
  if (source === 'priority' && target === 'concurrency-key') {
    return statusOf('batching') === 'bypassed'
  }
  if (target === 'certificate' && source !== 'agent-evals') {
    return from === 'failed'
  }
  return from !== 'idle' && from !== 'skipped' && from !== 'bypassed'
}

export interface FlowCanvasProps {
  nodes: PrimitiveState[]
  auditLog: AuditLogEntry[]
  runStatus: RunOverallStatus
  review?: AppealReviewResponse
}

export function FlowCanvas({
  nodes,
  auditLog,
  runStatus,
  review,
}: FlowCanvasProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<PrimitiveNodeId | null>(
    null,
  )

  const stateById = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes],
  )

  const flowNodes = useMemo<(StageNode | PhaseNode)[]>(
    () => [
      ...PHASE_NODES,
      ...PIPELINE_PHASES.flatMap((phase, column) =>
        phase.nodeIds.map((id, row): StageNode => {
          const state = stateById.get(id)
          return {
            id,
            type: 'stage',
            position: {
              x: column * (LANE_WIDTH + COLUMN_GAP) + LANE_PADDING,
              y: LANE_HEADER + row * (NODE_HEIGHT + ROW_GAP),
            },
            width: NODE_WIDTH,
            height: NODE_HEIGHT,
            // Keeps handle positions, and so edges, stable between polls.
            measured: { width: NODE_WIDTH, height: NODE_HEIGHT },
            draggable: false,
            data: {
              id,
              state,
              status: getStageStatus(state, runStatus),
              selected: selectedNodeId === id,
              review,
            },
          }
        }),
      ),
    ],
    [stateById, runStatus, selectedNodeId, review],
  )

  const flowEdges = useMemo<Edge[]>(() => {
    const statusOf = (id: PrimitiveNodeId) =>
      getStageStatus(stateById.get(id), runStatus)

    return ROUTES.map((route) => {
      const taken = isRouteTaken(route, statusOf)
      const active = taken && isActiveStatus(statusOf(route.target))
      const denied = taken && route.target === 'certificate' && !!route.label
      const color = denied
        ? '#fb7185'
        : active
          ? '#c4b5fd'
          : taken
            ? '#34d399'
            : '#4b4168'
      return {
        id: `${route.source}->${route.target}`,
        source: route.source,
        target: route.target,
        sourceHandle: route.sourceHandle,
        targetHandle: route.targetHandle,
        type: 'smoothstep',
        animated: active,
        zIndex: taken ? 1 : 0,
        label: route.label,
        labelStyle: { fill: taken ? '#ffffff' : '#a79fc0', fontSize: 11 },
        labelBgStyle: { fill: '#17112a' },
        labelBgPadding: [5, 3],
        labelBgBorderRadius: 4,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 14,
          height: 14,
          color,
        },
        style: {
          stroke: color,
          strokeWidth: taken ? 2.5 : 1.5,
          ...(route.label && !taken ? { strokeDasharray: '4 5' } : {}),
        },
      }
    })
  }, [stateById, runStatus])

  const selectedState = selectedNodeId
    ? stateById.get(selectedNodeId)
    : undefined
  const selectedMeta = selectedNodeId ? STAGE_META[selectedNodeId] : null
  const selectedLogs = selectedNodeId
    ? auditLog.filter((entry) => entry.nodeId === selectedNodeId)
    : []

  return (
    <section className="relative overflow-hidden rounded-2xl bg-[#17112a] text-white shadow-xl shadow-violet-950/20">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-white/10 px-5 py-4">
        <div>
          <h2 className="font-semibold">The appeal’s journey</h2>
          <p className="text-xs text-white/60">
            Follow the lit path. Click a stage to see what it does.
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/70">
          {LEGEND.map((item) => (
            <li key={item.label} className="flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${item.dot}`} />
              {item.label}
            </li>
          ))}
        </ul>
      </div>

      <div className="flow-stage h-125 w-full">
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={NODE_TYPES}
          className="dark"
          fitView
          fitViewOptions={{ padding: 0.04 }}
          minZoom={0.25}
          zoomOnScroll={false}
          preventScrolling={false}
          nodesConnectable={false}
          elementsSelectable
          onNodeClick={(_, node) => {
            if (node.type === 'stage') {
              setSelectedNodeId(node.id as PrimitiveNodeId)
            }
          }}
          onPaneClick={() => setSelectedNodeId(null)}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={22} size={1} color="#3a2f5c" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      {selectedNodeId && selectedMeta && (
        <aside className="absolute inset-y-0 right-0 z-20 flex w-full max-w-sm flex-col border-l border-border bg-card text-card-foreground shadow-2xl motion-safe:animate-in motion-safe:slide-in-from-right-8">
          <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
            <div>
              <p className="text-xs text-muted-foreground">
                Stage {PRIMITIVE_NODE_IDS.indexOf(selectedNodeId) + 1} ·{' '}
                {selectedMeta.primitive}
              </p>
              <p className="font-semibold">{selectedMeta.label}</p>
            </div>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Close stage details"
              onClick={() => setSelectedNodeId(null)}
            >
              <X className="size-4" />
            </Button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
            <p className="text-sm">{selectedMeta.what}</p>

            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-muted-foreground">Status</dt>
                <dd className="font-medium">
                  {getStatusLabel(
                    selectedNodeId,
                    getStageStatus(selectedState, runStatus),
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Started</dt>
                <dd className="font-medium tabular-nums">
                  {selectedState?.startedAt
                    ? new Date(selectedState.startedAt).toLocaleTimeString()
                    : 'Not started'}
                </dd>
              </div>
            </dl>

            <div>
              <p className="mb-1.5 font-medium">Step data</p>
              {selectedState?.payload !== undefined ? (
                <pre className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-[11px] leading-relaxed">
                  {JSON.stringify(selectedState.payload, null, 2)}
                </pre>
              ) : (
                <p className="text-muted-foreground">Nothing recorded yet.</p>
              )}
            </div>

            <div>
              <p className="mb-1.5 font-medium">Log</p>
              {selectedLogs.length > 0 ? (
                <ul className="space-y-2">
                  {selectedLogs.map((entry, idx) => (
                    <li key={`${entry.timestamp}-${idx}`}>
                      <p className="tabular-nums text-muted-foreground">
                        {new Date(entry.timestamp).toLocaleTimeString()}
                      </p>
                      <p>{entry.message}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">Nothing logged yet.</p>
              )}
            </div>
          </div>
        </aside>
      )}
    </section>
  )
}
