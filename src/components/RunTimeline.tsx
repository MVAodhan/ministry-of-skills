import { PRIMITIVE_NODE_IDS, type RunStatusResponse } from '../contracts/vet'
import {
  STAGE_META,
  formatDuration,
  getStageElapsedMs,
  getStageStatus,
  isTerminalRun,
  useNow,
  type StageDisplayStatus,
} from '../lib/pipeline'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from './ui/card'

const BAR: Record<StageDisplayStatus, string> = {
  idle: 'bg-muted',
  running: 'bg-violet-500',
  sleeping: 'bg-sky-500',
  waiting: 'bg-amber-400',
  failed: 'bg-rose-500',
  completed: 'bg-emerald-500',
  skipped: 'bg-muted',
  bypassed: 'bg-zinc-400',
}

export function RunTimeline({ run }: { run: RunStatusResponse }) {
  const terminal = isTerminalRun(run.status)
  const now = useNow(!terminal)
  const firstTimestamp = run.auditLog[0]?.timestamp
  const start = firstTimestamp ? Date.parse(firstTimestamp) : now
  const end = terminal && run.updatedAt ? Date.parse(run.updatedAt) : now
  const span = Math.max(1_000, end - start)

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>Where the time went</CardTitle>
          <CardDescription>
            When each stage started and how long it took.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="space-y-1.5">
            {PRIMITIVE_NODE_IDS.map((id) => {
              const state = run.nodes.find((n) => n.id === id)
              const status = getStageStatus(state, run.status)
              const elapsed = getStageElapsedMs(state, now)
              const offset = state?.startedAt
                ? Math.max(0, Date.parse(state.startedAt) - start)
                : 0
              const left = Math.min(99, (offset / span) * 100)
              const width =
                elapsed === null
                  ? 0
                  : Math.min(100 - left, Math.max(1, (elapsed / span) * 100))
              return (
                <li
                  key={id}
                  className="grid grid-cols-[7.5rem_1fr_4rem] items-center gap-3 text-xs"
                >
                  <span
                    className={`truncate ${elapsed === null ? 'text-muted-foreground' : 'font-medium'}`}
                  >
                    {STAGE_META[id].label}
                  </span>
                  <span className="relative h-3 overflow-hidden rounded-full bg-muted/70">
                    {elapsed !== null && (
                      <span
                        className={`absolute inset-y-0 rounded-full ${BAR[status]}`}
                        style={{ left: `${left}%`, width: `${width}%` }}
                      />
                    )}
                  </span>
                  <span className="text-right tabular-nums text-muted-foreground">
                    {status === 'bypassed'
                      ? 'Bypassed'
                      : status === 'skipped'
                        ? 'Skipped'
                        : elapsed === null
                          ? '–'
                          : formatDuration(elapsed)}
                  </span>
                </li>
              )
            })}
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Case log</CardTitle>
          <CardDescription>Newest first, timed from filing.</CardDescription>
        </CardHeader>
        <CardContent>
          {run.auditLog.length > 0 ? (
            <ol className="max-h-80 space-y-4 overflow-y-auto border-l border-border pl-4">
              {run.auditLog
                .map((entry, index) => ({ entry, index }))
                .reverse()
                .map(({ entry, index }) => (
                  <li key={index} className="relative text-xs">
                    <span
                      className={`absolute top-1 -left-[1.2rem] size-2 rounded-full ${index === run.auditLog.length - 1 ? 'bg-primary' : 'bg-border'}`}
                    />
                    <p className="tabular-nums text-muted-foreground">
                      +
                      {formatDuration(
                        Math.max(0, Date.parse(entry.timestamp) - start),
                      )}
                      {entry.nodeId ? ` · ${STAGE_META[entry.nodeId].label}` : ''}
                    </p>
                    <p className="mt-0.5 break-words">{entry.message}</p>
                  </li>
                ))}
            </ol>
          ) : (
            <p className="text-xs text-muted-foreground">Nothing logged yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
