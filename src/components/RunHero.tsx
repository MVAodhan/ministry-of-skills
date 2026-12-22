import type { ReactNode } from 'react'
import { Ban, Gavel, PartyPopper, Undo2, type LucideIcon } from 'lucide-react'

import { PRIMITIVE_NODE_IDS, type RunStatusResponse } from '../contracts/vet'
import {
  PIPELINE_PHASES,
  STAGE_META,
  formatDuration,
  getActiveStage,
  getStageElapsedMs,
  getStageStatus,
  isTerminalRun,
  useNow,
  type StageDisplayStatus,
} from '../lib/pipeline'

type Tone = 'live' | 'sleep' | 'action' | 'success' | 'danger' | 'neutral'

const TONE: Record<Tone, { panel: string; accent: string }> = {
  live: { panel: 'from-violet-600/40', accent: 'text-violet-300' },
  sleep: { panel: 'from-sky-600/40', accent: 'text-sky-300' },
  action: { panel: 'from-amber-500/45', accent: 'text-amber-300' },
  success: { panel: 'from-emerald-600/45', accent: 'text-emerald-300' },
  danger: { panel: 'from-rose-600/45', accent: 'text-rose-300' },
  neutral: { panel: 'from-zinc-600/40', accent: 'text-zinc-300' },
}

const SEGMENT: Record<StageDisplayStatus, string> = {
  idle: 'bg-white/10',
  running: 'bg-violet-400 motion-safe:animate-pulse',
  sleeping: 'bg-sky-400 motion-safe:animate-pulse',
  waiting: 'bg-amber-400 motion-safe:animate-pulse',
  failed: 'bg-rose-400',
  completed: 'bg-emerald-400',
  skipped: 'bg-white/10',
  bypassed: 'bg-white/25',
}

interface HeroCopy {
  tone: Tone
  eyebrow: string
  headline: string
  detail: string
  icon: LucideIcon
}

function describeRun(run: RunStatusResponse): HeroCopy {
  if (run.status === 'completed') {
    return {
      tone: 'success',
      eyebrow: 'Case closed',
      headline: 'Unbanned. Welcome back to chat!',
      detail: run.verdict?.summary ?? 'The appeal cleared every review.',
      icon: PartyPopper,
    }
  }
  if (run.status === 'denied' || run.status === 'failed') {
    return {
      tone: 'danger',
      eyebrow: run.failFastReason
        ? 'Case closed at the red flag gate'
        : 'Case closed',
      headline: 'Appeal denied. The ban stays.',
      detail:
        run.failFastReason ??
        run.verdict?.summary ??
        'The appeal did not pass review.',
      icon: Ban,
    }
  }
  if (run.status === 'aborted') {
    return {
      tone: 'neutral',
      eyebrow: 'Case withdrawn',
      headline: 'Appeal withdrawn',
      detail: 'The run was cancelled, so no further stages will start.',
      icon: Undo2,
    }
  }

  const active = getActiveStage(run.nodes)
  if (!active) {
    const started = run.auditLog.length > 0
    return {
      tone: 'live',
      eyebrow: started ? 'Between stages' : 'No activity yet',
      headline: started ? 'Moving to the next stage' : 'Waiting for this run',
      detail: started
        ? 'Inngest is scheduling the next step.'
        : 'Nothing has been recorded for this run ID.',
      icon: Gavel,
    }
  }

  const meta = STAGE_META[active.id]
  const phase = PIPELINE_PHASES.findIndex((p) => p.nodeIds.includes(active.id))
  const stage = PRIMITIVE_NODE_IDS.indexOf(active.id) + 1
  return {
    tone:
      active.state.status === 'waiting'
        ? 'action'
        : active.state.status === 'sleeping'
          ? 'sleep'
          : 'live',
    eyebrow: `${PIPELINE_PHASES[phase].title} · Stage ${stage} of ${PRIMITIVE_NODE_IDS.length} · ${meta.primitive}`,
    headline: meta.now,
    detail: meta.what,
    icon: meta.icon,
  }
}

export function RunHero({
  run,
  actions,
}: {
  run: RunStatusResponse
  actions?: ReactNode
}) {
  const terminal = isTerminalRun(run.status)
  const now = useNow(!terminal)
  const copy = describeRun(run)
  const tone = TONE[copy.tone]
  const Icon = copy.icon

  const active = terminal ? null : getActiveStage(run.nodes)
  const windowMs = active ? STAGE_META[active.id].windowMs : undefined
  const elapsed = active ? getStageElapsedMs(active.state, now) : null
  const remaining =
    windowMs !== undefined && elapsed !== null
      ? Math.max(0, windowMs - elapsed)
      : null
  const fraction =
    remaining !== null && windowMs ? remaining / windowMs : terminal ? 1 : 0

  const startedAt = run.auditLog[0]?.timestamp
  const endedAt = terminal && run.updatedAt ? Date.parse(run.updatedAt) : now
  const total = startedAt
    ? Math.max(0, endedAt - Date.parse(startedAt))
    : null

  return (
    <section
      className={`overflow-hidden rounded-2xl bg-[#17112a] bg-gradient-to-br ${tone.panel} via-transparent to-transparent text-white shadow-xl shadow-violet-950/20`}
    >
      <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center">
        <div className={`relative size-24 shrink-0 ${tone.accent}`}>
          <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
            <circle
              cx="50"
              cy="50"
              r="44"
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.2"
              strokeWidth="6"
            />
            <circle
              cx="50"
              cy="50"
              r="44"
              fill="none"
              stroke="currentColor"
              strokeWidth="6"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray="100"
              strokeDashoffset={100 - fraction * 100}
              className="transition-[stroke-dashoffset] duration-300 ease-linear"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            {remaining !== null && remaining > 0 ? (
              <>
                <span className="text-2xl font-bold tabular-nums text-white">
                  {Math.ceil(remaining / 1_000)}
                </span>
                <span className="text-[10px]">sec left</span>
              </>
            ) : (
              <Icon className="size-9" />
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-1.5" aria-live="polite">
          <p className={`text-xs font-semibold ${tone.accent}`}>
            {copy.eyebrow}
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-balance">
            {copy.headline}
          </h2>
          <p className="max-w-2xl text-sm text-white/75">{copy.detail}</p>
          {actions && (
            <div className="flex flex-wrap items-center gap-2 pt-3">
              {actions}
            </div>
          )}
        </div>

        {total !== null && (
          <div className="shrink-0 sm:text-right">
            <p className="text-xs text-white/60">
              {terminal ? 'Total time' : 'Running for'}
            </p>
            <p className="text-xl font-semibold tabular-nums">
              {formatDuration(total)}
            </p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-4 gap-3 border-t border-white/10 bg-black/20 px-6 py-4">
        {PIPELINE_PHASES.map((phase) => (
          <div key={phase.title} className="min-w-0 space-y-1.5">
            <div className="flex gap-1">
              {phase.nodeIds.map((id) => (
                <span
                  key={id}
                  title={STAGE_META[id].label}
                  className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${SEGMENT[
                    getStageStatus(
                      run.nodes.find((n) => n.id === id),
                      run.status,
                    )
                    ]
                    }`}
                />
              ))}
            </div>
            <p className="truncate text-xs text-white/70">{phase.title}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
