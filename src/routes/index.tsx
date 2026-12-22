import { useEffect, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Show, SignInButton } from '@clerk/tanstack-react-start'
import {
  ArrowRight,
  CheckCircle2,
  Gavel,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'

import { Logo } from '../components/Logo'
import { Button } from '../components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../components/ui/card'
import HeaderUser from '../integrations/clerk/header-user'
import { PIPELINE_PHASES, STAGE_META } from '../lib/pipeline'
import { submitAppeal, type SubmitAppealResponse } from '../server/actions'

export const Route = createFileRoute('/')({ component: Home })

type ActionBanner =
  | { kind: 'success'; title: string; detail: string; runId: string }
  | { kind: 'warning'; title: string; detail: string }
  | { kind: 'error'; title: string; detail: string }

interface FiledDossier {
  runId: string
  username: string
  banReason: string
  priority: boolean
  filedAt: string
}

interface AppealPreset {
  label: string
  outcome: string
  timing: string
  username: string
  banReason: string
  appealText: string
  priority: boolean
}

const APPEAL_PRESETS: AppealPreset[] = [
  {
    label: 'The sincere apology',
    outcome: 'Takes the VIP lane, then needs your sign-off.',
    timing: 'At least 20s, plus your decision',
    username: 'cozy_coder42',
    banReason: 'Backseat spoilers during boss fight',
    appealText:
      "Hey mods, I'm really sorry for posting boss spoilers in chat last night. I got way too excited and forgot the no-backseating rule. Totally my fault — I re-read the chat rules and won't do it again!",
    priority: true,
  },
  {
    label: '“My little brother did it”',
    outcome: 'Hits the red flag gate and is denied on the spot.',
    timing: 'At least 5s',
    username: 'xX_ragebait_Xx',
    banReason: 'Spamming scam links in chat',
    appealText:
      'unban me pls my little brother was on my account and clicked http://free-nitro.example',
    priority: true,
  },
  {
    label: 'The patient lurker',
    outcome: 'Waits in the batch window with other standard appeals.',
    timing: 'Up to 40s of timers, plus your decision',
    username: 'lurker_sam',
    banReason: 'Accidental link tripped AutoMod',
    appealText:
      'Hi mods! I accidentally pasted a clip link while quoting someone in chat and tripped AutoMod. My mistake — I apologize and will check before pasting next time.',
    priority: false,
  },
]

const DOSSIERS_STORAGE_KEY = 'ministry:filed-appeals'

function loadFiledDossiers(): FiledDossier[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.sessionStorage.getItem(DOSSIERS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as FiledDossier[]) : []
  } catch {
    return []
  }
}

function saveFiledDossiers(dossiers: FiledDossier[]): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(
      DOSSIERS_STORAGE_KEY,
      JSON.stringify(dossiers.slice(0, 10)),
    )
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

async function parseServerActionError(err: unknown): Promise<ActionBanner> {
  let payload: unknown = err

  if (err instanceof Response) {
    try {
      payload = await err.json()
    } catch {
      return {
        kind: err.status === 429 ? 'warning' : 'error',
        title: `${err.status} — ${err.statusText || 'Request Failed'}`,
        detail:
          err.status === 429
            ? 'Rate limit exceeded: please wait a moment before trying again.'
            : err.status === 401
              ? 'Unauthorized: please sign in to file an unban appeal.'
              : 'Could not process your appeal.',
      }
    }
  }

  if (payload && typeof payload === 'object') {
    const maybeStatus =
      'status' in payload ? (payload as { status?: unknown }).status : undefined
    const maybeError =
      'error' in payload ? (payload as { error?: unknown }).error : undefined
    if (maybeStatus === 429 && typeof maybeError === 'string') {
      return {
        kind: 'warning',
        title: '429 — Rate Limit Exceeded',
        detail: maybeError,
      }
    }
    if (maybeStatus === 401 && typeof maybeError === 'string') {
      return {
        kind: 'error',
        title: '401 — Unauthorized',
        detail: maybeError,
      }
    }
    if (
      'message' in payload &&
      typeof (payload as { message?: unknown }).message === 'string'
    ) {
      return {
        kind: 'error',
        title: 'Request Failed',
        detail: (payload as { message: string }).message,
      }
    }
  }
  return {
    kind: 'error',
    title: 'Request Failed',
    detail: 'An unexpected error occurred while submitting the appeal.',
  }
}

function Home() {

  const [username, setUsername] = useState('')
  const [banReason, setBanReason] = useState('')
  const [appealText, setAppealText] = useState('')
  const [priority, setPriority] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [dossiers, setDossiers] = useState<FiledDossier[]>([])
  const [banner, setBanner] = useState<ActionBanner | null>(null)

  useEffect(() => {
    setDossiers(loadFiledDossiers())
  }, [])

  const recentAppeals = dossiers.slice(0, 3)

  async function submitForm(payload: {
    username: string
    banReason: string
    appealText: string
    priority: boolean
  }) {
    setIsSubmitting(true)
    setBanner(null)

    try {
      const result: SubmitAppealResponse = await submitAppeal({
        data: payload,
      })

      if (!result.ok) {
        if (result.status === 429) {
          setBanner({
            kind: 'warning',
            title: '429 — Rate Limit Exceeded',
            detail: result.error,
          })
        } else {
          setBanner({
            kind: 'error',
            title: `${result.status} — Unauthorized`,
            detail: result.error,
          })
        }
        return
      }

      const filed: FiledDossier = {
        runId: result.request.runId,
        username: result.request.username,
        banReason: result.request.banReason,
        priority: result.request.priority,
        filedAt: new Date().toLocaleTimeString(),
      }
      setDossiers((prev) => {
        const next = [filed, ...prev.filter((d) => d.runId !== filed.runId)].slice(
          0,
          10,
        )
        saveFiledDossiers(next)
        return next
      })
      setBanner({
        kind: 'success',
        title: `Appeal filed for @${result.request.username}`,
        detail: `The review has started. You can file ${result.rateLimit.remaining} more this minute.`,
        runId: result.request.runId,
      })
    } catch (err) {
      setBanner(await parseServerActionError(err))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await submitForm({ username, banReason, appealText, priority })
  }

  async function handlePreset(preset: AppealPreset) {
    setUsername(preset.username)
    setBanReason(preset.banReason)
    setAppealText(preset.appealText)
    setPriority(preset.priority)
    await submitForm({
      username: preset.username,
      banReason: preset.banReason,
      appealText: preset.appealText,
      priority: preset.priority,
    })
  }


  return (
    <div className="min-h-screen bg-gradient-to-b from-purple-50/80 via-background to-background text-foreground dark:from-purple-950/30">
      <header className="border-b border-primary/20 bg-card/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Logo className="size-10 shrink-0" />
            <div>
              <p className="text-sm font-bold tracking-tight">
                Ministry of Unbans
              </p>
              <p className="text-xs text-muted-foreground">
                12-Primitive Community Mod Pipeline
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <HeaderUser />
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10">
        <section className="overflow-hidden rounded-2xl border border-violet-200 bg-linear-to-br from-violet-200 via-violet-100 to-fuchsia-50 text-violet-950 shadow-lg shadow-violet-500/10">
          <div className="space-y-3 px-6 py-10 sm:px-10">
            <h1 className="max-w-2xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">
              One Twitch unban. Fourteen stages of bureaucracy.
            </h1>
            <p className="max-w-xl text-violet-900/80">
              File an appeal and watch it work through the Ministry live, from
              spam control to a human verdict and an official decree.
            </p>
          </div>
          <ol className="grid grid-cols-1 gap-px border-t border-violet-200 bg-violet-200 sm:grid-cols-2 lg:grid-cols-4">
            {PIPELINE_PHASES.map((phase, index) => (
              <li key={phase.title} className="space-y-3 bg-white p-5">
                <div>
                  <p className="font-semibold">
                    {index + 1}. {phase.title}
                  </p>
                  <p className="text-xs text-violet-900/70">{phase.summary}</p>
                </div>
                <ul className="space-y-1.5 text-xs text-violet-950/85">
                  {phase.nodeIds.map((id) => {
                    const { icon: Icon, label } = STAGE_META[id]
                    return (
                      <li key={id} className="flex items-center gap-2">
                        <Icon className="size-3.5 text-violet-500" />
                        {label}
                      </li>
                    )
                  })}
                </ul>
              </li>
            ))}
          </ol>
        </section>

        <Show when="signed-out">
          <Card className="max-w-xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-primary" />
                Moderator Sign-In Required
              </CardTitle>
              <CardDescription>
                Sign in with Clerk to file test appeals, approve unbans, or
                withdraw in-flight appeals. Rate-limited to 3 filings per
                minute.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SignInButton mode="modal">
                <Button size="lg">Sign in to Mod Desk</Button>
              </SignInButton>
            </CardContent>
            <CardFooter className="text-xs text-muted-foreground">
              Unauthenticated calls to appeal actions return HTTP 401.
            </CardFooter>
          </Card>
        </Show>

        <Show when="signed-in">
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold">Send in a sample case</h2>
              <p className="text-sm text-muted-foreground">
                Each one takes a different route. You can file 3 per minute.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {APPEAL_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handlePreset(preset)}
                  className="group flex flex-col gap-2 rounded-xl border border-border bg-card p-4 text-left transition-all outline-none hover:-translate-y-0.5 hover:border-primary hover:shadow-lg hover:shadow-primary/10 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50"
                >
                  <span className="flex items-center justify-between gap-2 font-semibold">
                    {preset.label}
                    <ArrowRight className="size-4 text-primary transition-transform group-hover:translate-x-1" />
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {preset.outcome}
                  </span>
                  <span className="mt-auto pt-2 text-xs font-medium text-primary">
                    {preset.timing}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {banner && (
            <Card
              className={
                banner.kind === 'error'
                  ? 'bg-destructive/5 ring-destructive/40'
                  : banner.kind === 'warning'
                    ? 'bg-amber-500/5 ring-amber-500/40'
                    : 'bg-emerald-500/5 ring-emerald-500/40'
              }
            >
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  {banner.kind === 'success' ? (
                    <CheckCircle2 className="size-4 text-emerald-600" />
                  ) : (
                    <ShieldAlert className="size-4 text-amber-600" />
                  )}
                  {banner.title}
                </CardTitle>
                <CardDescription className="text-foreground/80">
                  {banner.detail}
                </CardDescription>
                {banner.kind === 'success' && (
                  <Link
                    to="/runs/$runId"
                    params={{ runId: banner.runId }}
                    className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/80"
                  >
                    Watch it live
                    <ArrowRight className="size-4" />
                  </Link>
                )}
              </CardHeader>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Or write your own appeal</CardTitle>
              <CardDescription>
                Plead your case and see how the Ministry rules.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="username"
                      className="text-xs font-medium text-foreground"
                    >
                      Twitch Username
                    </label>
                    <input
                      id="username"
                      type="text"
                      required
                      placeholder="cozy_coder42"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="h-9 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="banReason"
                      className="text-xs font-medium text-foreground"
                    >
                      Original Ban Reason
                    </label>
                    <input
                      id="banReason"
                      type="text"
                      required
                      placeholder="Backseat spoilers during boss fight"
                      value={banReason}
                      onChange={(e) => setBanReason(e.target.value)}
                      className="h-9 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="appealText"
                    className="text-xs font-medium text-foreground"
                  >
                    Viewer&apos;s Unban Appeal Message
                  </label>
                  <textarea
                    id="appealText"
                    required
                    rows={3}
                    placeholder="Explain what happened and why the mods should unban you…"
                    value={appealText}
                    onChange={(e) => setAppealText(e.target.value)}
                    className="rounded-lg border border-input bg-background p-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  />
                </div>

                <label className="flex items-start gap-2.5 rounded-lg border border-primary/20 bg-secondary/40 p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={priority}
                    onChange={(e) => setPriority(e.target.checked)}
                    className="mt-0.5 size-4 rounded border-input accent-primary"
                  />
                  <span>
                    <span className="font-medium">
                      VIP / Mistaken Ban Priority
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Checked: skips the 20s Mod Batch Window and runs with
                      Inngest priority boost (+120). Unchecked: queues into the
                      20s / max-3 batch window with other standard appeals.
                    </span>
                  </span>
                </label>

                <div className="rounded-lg border border-red-500/20 bg-red-50/50 px-3 py-2 text-xs text-red-900 dark:bg-red-950/25 dark:text-red-200">
                  <span className="font-semibold">When Fail Fast triggers:</span>{' '}
                  Appeals are auto-denied immediately (skipping cool-down, mod
                  sign-off, and LLM eval) if parallel checks find a{' '}
                  <strong>critical</strong> flag (scam link, ban-evasion threat,
                  mod hostility, or &lt;20-char appeal) or{' '}
                  <strong>2+ high-severity</strong> flags (e.g. classic
                  &ldquo;my little brother&rdquo; / &ldquo;cat on keyboard&rdquo;
                  excuses).
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" disabled={isSubmitting}>
                    <Send className="size-4" />
                    {isSubmitting ? 'Filing Appeal…' : 'Submit Appeal'}
                  </Button>

                </div>
              </form>
            </CardContent>
          </Card>

          {recentAppeals.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold tracking-tight text-foreground">
                  Current Appeal Dossiers ({recentAppeals.length})
                </h2>
                <span className="text-xs text-muted-foreground">
                  Click any dossier to open its 14-stage live review
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {recentAppeals.map((appeal, idx) => (
                  <Link
                    key={appeal.runId}
                    to="/runs/$runId"
                    params={{ runId: appeal.runId }}
                    className="group block"
                  >
                    <Card
                      className={`h-full transition-colors hover:border-primary hover:bg-muted/30 ${idx === 0 ? 'border-primary/50' : ''
                        }`}
                    >
                      <CardHeader>
                        <CardTitle className="flex items-center justify-between gap-2 text-sm">
                          <span className="flex items-center gap-1.5 truncate">
                            <Gavel className="size-3.5 shrink-0 text-primary" />
                            @{appeal.username}
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-primary transition-transform group-hover:translate-x-0.5">
                            Open
                            <ArrowRight className="size-3" />
                          </span>
                        </CardTitle>
                        <CardDescription className="space-y-1.5">
                          <span className="line-clamp-2 block text-xs text-foreground">
                            {appeal.banReason}
                          </span>
                          <span className="block font-mono text-[11px]">
                            {appeal.filedAt} ·{' '}
                            {appeal.priority ? 'VIP Priority' : 'Batched'}
                          </span>
                        </CardDescription>
                      </CardHeader>
                    </Card>
                  </Link>
                ))}
              </div>
            </section>
          )}


        </Show>
      </main>
    </div>
  )
}
