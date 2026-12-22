import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Show } from '@clerk/tanstack-react-start'
import {
  ArrowLeft,

  OctagonX,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'

import { ContentPanel } from '../../components/ContentPanel'
import { FlowCanvas } from '../../components/FlowCanvas'
import { Logo } from '../../components/Logo'
import { RunHero } from '../../components/RunHero'
import { RunTimeline } from '../../components/RunTimeline'
import { Button } from '../../components/ui/button'
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/card'
import type { RunOverallStatus, RunStatusResponse } from '../../contracts/vet'
import HeaderUser from '../../integrations/clerk/header-user'
import {
  sendAbort,
  sendModDecision,
  type SignalActionResponse,
} from '../../server/actions'

export const Route = createFileRoute('/runs/$runId')({
  component: RunInspectionPage,
})


async function fetchRunStatus(runId: string): Promise<RunStatusResponse> {
  const res = await fetch(`/api/status/${encodeURIComponent(runId)}`)
  if (!res.ok) {
    throw new Error(`Status endpoint returned HTTP ${res.status}`)
  }
  return (await res.json()) as RunStatusResponse
}

function RunInspectionPage() {
  const { runId } = Route.useParams()
  const [signalBusy, setSignalBusy] = useState(false)
  const [actionNotice, setActionNotice] = useState<{
    kind: 'success' | 'error'
    text: string
  } | null>(null)

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['run-status', runId],
    queryFn: () => fetchRunStatus(runId),
    refetchInterval: 1000,
  })

  const overallStatus: RunOverallStatus = data?.status ?? 'idle'

  async function handleModDecision(approved: boolean) {
    setSignalBusy(true)
    setActionNotice(null)
    try {
      const res: SignalActionResponse = await sendModDecision({
        data: { runId, approved },
      })
      if (!res.ok) {
        setActionNotice({ kind: 'error', text: res.error })
      } else {
        setActionNotice({
          kind: 'success',
          text: approved
            ? 'Mod approval sent — advancing to Head Mod LLM judge.'
            : 'Mod denial sent — closing appeal as STAY BANNED.',
        })
        await refetch()
      }
    } catch (err) {
      setActionNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to send decision.',
      })
    } finally {
      setSignalBusy(false)
    }
  }

  async function handleAbort() {
    setSignalBusy(true)
    setActionNotice(null)
    try {
      const res: SignalActionResponse = await sendAbort({
        data: { runId, reason: 'Withdrawn during cool-down timer' },
      })
      if (!res.ok) {
        setActionNotice({ kind: 'error', text: res.error })
      } else {
        setActionNotice({
          kind: 'success',
          text: 'Appeal withdrawn — run cancelled mid-sleep.',
        })
        await refetch()
      }
    } catch (err) {
      setActionNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to abort appeal.',
      })
    } finally {
      setSignalBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-purple-50/80 via-background to-background text-foreground dark:from-purple-950/30">
      <header className="border-b border-primary/20 bg-card/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              Appeal Desk
            </Link>
            <div className="flex items-center gap-2">
              <Logo className="size-7 shrink-0" />
              <span className="text-sm font-semibold tracking-tight">
                Appeal Dossier
              </span>
            </div>
          </div>
          <HeaderUser />
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold tracking-tight">
              {data?.username ? `@${data.username}` : 'Live Unban Appeal'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {data?.banReason ? `Banned for: ${data.banReason}` : `Run ${runId}`}
              {data?.priority ? ' · VIP priority' : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
            >
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
          </div>
        </div>

        {actionNotice && (
          <Card
            className={
              actionNotice.kind === 'error'
                ? 'border-destructive/40 bg-destructive/5'
                : 'border-emerald-500/40 bg-emerald-500/5'
            }
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                {actionNotice.kind === 'error' ? (
                  <ShieldAlert className="size-4 text-destructive" />
                ) : (
                  <ShieldCheck className="size-4 text-emerald-600" />
                )}
                {actionNotice.text}
              </CardTitle>
            </CardHeader>
          </Card>
        )}

        {isError && (
          <Card className="border-destructive/40 bg-destructive/5">
            <CardHeader>
              <CardTitle className="text-sm text-destructive">
                Unable to poll appeal status
              </CardTitle>
              <CardDescription>
                {error instanceof Error ? error.message : 'Unknown error'}
              </CardDescription>
            </CardHeader>
          </Card>
        )}

        {isLoading || !data ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Loading appeal dossier…</CardTitle>
              <CardDescription>
                Connecting to <code>/api/status/{runId}</code>
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <>
            <RunHero
              run={data}
              actions={
                overallStatus === 'waiting' ? (
                  <>
                    <Show when="signed-in">
                      <Button
                        type="button"
                        size="lg"
                        disabled={signalBusy}
                        onClick={() => void handleModDecision(true)}
                        className="bg-amber-400 px-4 text-amber-950 hover:bg-amber-300"
                      >
                        <ShieldCheck className="size-4" />
                        Approve Unban
                      </Button>
                      <Button
                        type="button"
                        size="lg"
                        disabled={signalBusy}
                        onClick={() => void handleModDecision(false)}
                        className="bg-white/10 px-4 text-white hover:bg-white/20"
                      >
                        <OctagonX className="size-4" />
                        Deny Appeal
                      </Button>
                    </Show>
                    <Show when="signed-out">
                      <p className="text-sm">Sign in to make the call.</p>
                    </Show>
                  </>
                ) : overallStatus === 'sleeping' ? (
                  <Show when="signed-in">
                    <Button
                      type="button"
                      size="lg"
                      disabled={signalBusy}
                      onClick={handleAbort}
                      className="bg-white/10 px-4 text-white hover:bg-white/20"
                    >
                      <OctagonX className="size-4" />
                      Withdraw Appeal
                    </Button>
                  </Show>
                ) : undefined
              }
            />
            {data.appealText && (
              <Card
                className={
                  overallStatus === 'waiting'
                    ? 'border-2 border-yellow-500/70 bg-yellow-50/40 dark:bg-yellow-950/20'
                    : data.failFastReason
                      ? 'border-red-500/50 bg-red-50/30 dark:bg-red-950/20'
                      : ''
                }
              >
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <CardTitle className="text-sm">
                        {overallStatus === 'waiting'
                          ? 'Mod Review Required — Read Viewer Appeal'
                          : 'Submitted Unban Appeal'}
                      </CardTitle>
                      <CardDescription>
                        @{data.username ?? 'viewer'} · Original ban:{' '}
                        {data.banReason ?? 'unspecified'}
                      </CardDescription>
                    </div>

                  </div>
                  <blockquote className="mt-2 rounded-lg border border-border bg-background px-4 py-3 text-sm italic text-foreground">
                    &ldquo;{data.appealText}&rdquo;
                  </blockquote>
                  {data.failFastReason && (
                    <div className="mt-2 flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-50 px-3 py-2 text-xs text-red-900 dark:bg-red-950/50 dark:text-red-100">
                      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-red-600" />
                      <div className="space-y-0.5">
                        <p>
                          <span className="font-semibold">
                            Why Fail Fast rejected this appeal:{' '}
                          </span>
                          {data.failFastReason}
                        </p>
                        <p className="opacity-80">
                          Fail Fast short-circuits the pipeline on any critical
                          flag (scam link, ban evasion, hostility, or zero-effort
                          appeal) or 2+ high-severity flags, saving mod time and
                          LLM tokens.
                        </p>
                      </div>
                    </div>
                  )}
                </CardHeader>
              </Card>
            )}
            <FlowCanvas
              nodes={data.nodes}
              auditLog={data.auditLog}
              runStatus={data.status}
              review={data.review}
            />
            <RunTimeline run={data} />
            <ContentPanel run={data} />
          </>
        )}
      </main>
    </div>
  )
}
