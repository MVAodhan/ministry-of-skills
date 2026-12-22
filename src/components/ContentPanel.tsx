import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  Tooltip,
} from 'recharts'
import {
  CheckCircle2,
  Gavel,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'

import type { Finding, Severity } from '../contracts/scan'
import type { RunStatusResponse } from '../contracts/vet'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from './ui/card'
import { ChartContainer, type ChartConfig } from './ui/chart'

const SEVERITY_BADGE: Record<Severity, string> = {
  low: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  medium: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
  high: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200',
  critical: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200',
}

const RADAR_CONFIG: ChartConfig = {
  score: {
    label: 'Score',
    color: 'var(--color-primary)',
  },
}

export interface ContentPanelProps {
  run: RunStatusResponse
}

export function ContentPanel({ run }: ContentPanelProps) {
  const { review, verdict, certificate } = run
  const allFindings: Finding[] = review
    ? [
      ...review.checks.effort,
      ...review.checks.safety,
      ...review.checks.accountability,
    ]
    : []

  const positiveCount = allFindings.filter((f) => f.positive).length
  const riskCount = allFindings.filter((f) => !f.positive).length

  const radarData = verdict
    ? [
      { metric: 'Sincerity', score: verdict.sincerity_score },
      { metric: 'Accountability', score: verdict.accountability_score },
      { metric: 'Safety', score: verdict.safety_score },
      { metric: 'Community Fit', score: verdict.community_fit_score },
      { metric: 'Clarity', score: verdict.clarity_score },
    ]
    : []

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Official Mod Decree Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gavel className="size-4 text-primary" />
            Official Mod Decree
          </CardTitle>
          <CardDescription>
            Signed SHA-256 attestation of the moderation audit and final ruling.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {certificate ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center gap-4 rounded-xl bg-muted/50 px-4 py-8 text-center">
                <div
                  className={`decree-stamp flex items-center gap-3 rounded-lg border-4 border-double px-5 py-2.5 ${certificate.verdict === 'UNBANNED'
                    ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                    : 'border-red-600 text-red-700 dark:text-red-400'
                    }`}
                >
                  {certificate.verdict === 'UNBANNED' ? (
                    <ShieldCheck className="size-8 shrink-0" />
                  ) : (
                    <ShieldAlert className="size-8 shrink-0" />
                  )}
                  <p className="text-2xl font-black">
                    {certificate.verdict === 'UNBANNED'
                      ? 'UNBANNED'
                      : 'STAY BANNED'}
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">
                  Stamped {new Date(certificate.timestamp).toLocaleString()}
                </p>
              </div>

              {run.failFastReason && (
                <div className="rounded-lg border border-red-500/40 bg-red-50/70 px-3 py-2 text-xs text-red-900 dark:bg-red-950/40 dark:text-red-100">
                  <p className="font-semibold">Fail-Fast Reason</p>
                  <p className="mt-0.5">{run.failFastReason}</p>
                </div>
              )}

              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">
                  SHA-256 Decree Digest
                </p>
                <p className="break-all rounded-lg border border-border bg-muted/50 px-3 py-2 font-mono text-[11px]">
                  {certificate.hash}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              The decree is stamped as soon as the case is decided.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recharts 5-Axis Radar Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Head Mod Appeal Radar</CardTitle>
          <CardDescription>
            0–100 across all 5 community axes (higher is better).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {verdict ? (
            <ChartContainer
              config={RADAR_CONFIG}
              className="mx-auto aspect-square max-h-65"
            >
              <RadarChart data={radarData}>
                <PolarGrid />
                <PolarAngleAxis dataKey="metric" />
                <PolarRadiusAxis angle={90} domain={[0, 100]} tickCount={5} />
                <Tooltip />
                <Radar
                  name="Score"
                  dataKey="score"
                  stroke="var(--color-score)"
                  fill="var(--color-score)"
                  fillOpacity={0.3}
                />
              </RadarChart>
            </ChartContainer>
          ) : (
            <div className="flex h-55 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
              Awaiting Head Mod Judge scores…
            </div>
          )}
        </CardContent>
      </Card>

      {/* Appeal Summary Card */}
      <Card>
        <CardHeader>
          <CardTitle>Appeal Dossier Summary</CardTitle>
          <CardDescription>
            {run.username ? `@${run.username}` : 'Viewer'} ·{' '}
            {run.banReason ?? 'Ban reason pending'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-border bg-muted/30 p-2.5">
              <p className="text-lg font-bold">{review?.wordCount ?? 0}</p>
              <p className="text-[11px] text-muted-foreground">Words</p>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-2.5">
              <p className="text-lg font-bold text-emerald-600">
                {positiveCount}
              </p>
              <p className="text-[11px] text-muted-foreground">Good Signals</p>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-2.5">
              <p className="text-lg font-bold text-red-600">{riskCount}</p>
              <p className="text-[11px] text-muted-foreground">Red Flags</p>
            </div>
          </div>

          {verdict ? (
            <div className="space-y-2 text-xs">
              <div>
                <p className="font-medium text-muted-foreground">
                  Head Mod Verdict
                </p>
                <p className="mt-0.5 text-foreground">{verdict.summary}</p>
              </div>
              <div>
                <p className="font-medium text-muted-foreground">Reasoning</p>
                <p className="mt-0.5 text-muted-foreground">
                  {verdict.reasoning}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Deterministic checks and Head Mod evaluation notes will appear
              here as the appeal progresses.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Deterministic Fan-Out Check Findings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            Deterministic Mod Checks
          </CardTitle>
          <CardDescription>
            Parallel fan-out results across Effort, Safety, and Accountability.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {allFindings.length > 0 ? (
            <ul className="max-h-70 space-y-2 overflow-y-auto pr-1">
              {allFindings.map((finding) => (
                <li
                  key={finding.id}
                  className="rounded-lg border border-border bg-muted/20 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-semibold text-foreground">
                      {finding.positive ? (
                        <CheckCircle2 className="size-3.5 text-emerald-600" />
                      ) : (
                        <ShieldAlert className="size-3.5 text-red-500" />
                      )}
                      {finding.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${finding.positive
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                        : SEVERITY_BADGE[finding.severity]
                        }`}
                    >
                      {finding.positive ? 'positive' : finding.severity}
                    </span>
                  </div>
                  <p className="mt-1 text-muted-foreground">
                    {finding.message}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-muted-foreground/80">
                    {finding.category} · {finding.rule}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Waiting for Mod Sub-Committee fan-out checks…
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
