"use client";

import { AlertOctagon, BadgeCheck, Bot, CheckCircle2, CircleDashed, CircleHelp, ExternalLink, Gauge, HelpCircle, Lightbulb, MinusCircle, ShieldCheck, Sparkles, XCircle } from "lucide-react";
import { DECISION_META, timeAgo } from "@/lib/format";
import type { AiAnalysis, Basis, Fact, HeuristicScore, Job, RequirementCheck } from "@/lib/types";
import { Badge, Button, Callout, Card, CardHeader, cn, EmptyState, Meter, ScoreRing, scoreToneOf } from "./ui";

const BASIS: Record<Basis, { label: string; tone: "success" | "warning" | "muted"; title: string }> = {
  verified: { label: "Verified", tone: "success", title: "Stated in the listing or a cited source" },
  inferred: { label: "Inferred", tone: "warning", title: "Reasoned from indirect evidence: double-check" },
  unknown: { label: "Unknown", tone: "muted", title: "No information found" },
};

export function BasisBadge({ basis }: { basis: Basis }) {
  const b = BASIS[basis];
  return <Badge tone={b.tone} title={b.title}>{b.label}</Badge>;
}

function hostOf(u: string) {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
}

export function SourceLinks({ urls }: { urls: string[] }) {
  if (!urls.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-x-2 gap-y-0.5">
      {urls.map((u) => (
        <a key={u} href={u} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-0.5 text-[11.5px] text-accent hover:underline">
          {hostOf(u)}
          <ExternalLink className="size-3" />
        </a>
      ))}
    </span>
  );
}

function Breakdown({ rows }: { rows: { dimension: string; score: number; weight: number; reasoning: string }[] }) {
  return (
    <ul className="space-y-4">
      {rows.map((r) => (
        <li key={r.dimension}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="font-medium">
              {r.dimension} <span className="font-normal text-faint">· weight {Math.round(r.weight * 100)}%</span>
            </span>
            <span className="tabular font-semibold">{Math.round(r.score)}</span>
          </div>
          <Meter value={r.score} />
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{r.reasoning}</p>
        </li>
      ))}
    </ul>
  );
}

export function HeuristicCard({ h }: { h: HeuristicScore }) {
  return (
    <Card>
      <CardHeader
        icon={<Gauge className="size-4" />}
        title={<span className="flex items-center gap-2">Quick pre-score <span className="tabular rounded border border-dashed border-border-strong px-1.5 text-[13px]" style={{ color: `var(--${scoreToneOf(h.score) === "accent" ? "accent" : scoreToneOf(h.score)})` }}>~{h.score}</span></span>}
        description="Rule-based keyword and rules check. Not AI: used only to triage which jobs deserve a full analysis."
      />
      <div className="space-y-5 px-5 pb-5">
        <Breakdown rows={h.breakdown} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 text-[12px] font-medium text-muted">Matched technologies</div>
            <div className="flex flex-wrap gap-1">{h.matchedSkills.length ? h.matchedSkills.map((s) => <Badge key={s} tone="success">{s}</Badge>) : <span className="text-[12.5px] text-faint">None detected</span>}</div>
          </div>
          <div>
            <div className="mb-1.5 text-[12px] font-medium text-muted">Not in your profile</div>
            <div className="flex flex-wrap gap-1">{h.missingSkills.length ? h.missingSkills.map((s) => <Badge key={s} tone="muted">{s}</Badge>) : <span className="text-[12.5px] text-faint">None detected</span>}</div>
          </div>
        </div>
        {h.locationNotes.length > 0 && (
          <ul className="space-y-1 text-[12.5px] text-fg-2">
            {h.locationNotes.map((n) => <li key={n}>• {n}</li>)}
          </ul>
        )}
      </div>
    </Card>
  );
}

function MeetsIcon({ v }: { v: RequirementCheck["candidateMeets"] }) {
  if (v === "yes") return <CheckCircle2 className="size-4 text-success" aria-label="Meets" />;
  if (v === "partial") return <CircleDashed className="size-4 text-warning" aria-label="Partially meets" />;
  if (v === "no") return <XCircle className="size-4 text-danger" aria-label="Does not meet" />;
  return <HelpCircle className="size-4 text-faint" aria-label="Unclear" />;
}

function Requirements({ title, rows }: { title: string; rows: RequirementCheck[] }) {
  if (!rows.length) return null;
  const met = rows.filter((r) => r.candidateMeets === "yes").length;
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-[12.5px]">
        <span className="font-semibold">{title}</span>
        <span className="tabular text-muted">{met}/{rows.length} met</span>
      </div>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {rows.map((r, i) => (
          <li key={i} className="flex gap-3 px-3 py-2.5">
            <span className="mt-0.5 shrink-0"><MeetsIcon v={r.candidateMeets} /></span>
            <div className="min-w-0">
              <div className="text-[13px] font-medium leading-snug">{r.item}</div>
              <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{r.evidence}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FactRow({ label, fact }: { label: string; fact: Fact }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-medium tracking-wide text-muted uppercase">{label}</span>
        <BasisBadge basis={fact.basis} />
      </div>
      <div className="text-[13px] leading-snug">{fact.value}</div>
      {fact.sources.length > 0 && <div className="mt-1.5"><SourceLinks urls={fact.sources} /></div>}
    </div>
  );
}

export function AnalysisView({ job, onAnalyze, analyzing, aiConfigured }: { job: Job; onAnalyze: () => void; analyzing: boolean; aiConfigured: boolean }) {
  const a: AiAnalysis | null = job.analysis;
  if (!a) {
    // Without AI, the free heuristic pre-score is the analysis; no upsell card.
    if (!aiConfigured) {
      return job.heuristic ? <HeuristicCard h={job.heuristic} /> : null;
    }
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <EmptyState
            icon={<Sparkles className="size-5" />}
            title={analyzing ? "Analysing…" : "No AI analysis yet"}
            action={
              <Button variant="primary" loading={analyzing} onClick={onAnalyze} disabled={!aiConfigured} icon={<Sparkles className="size-4" />}>
                {analyzing ? "Researching & scoring" : "Analyze with AI"}
              </Button>
            }
          >
            {aiConfigured
              ? "Researches the company on the web (with cited sources), reads the full listing, and compares it to your profile with a calibrated, explained score. About one minute."
              : "Add ANTHROPIC_API_KEY to .env.local (see Settings) to enable research and analysis. The quick pre-score is shown alongside."}
          </EmptyState>
        </Card>
        {job.heuristic && <HeuristicCard h={job.heuristic} />}
      </div>
    );
  }
  const d = DECISION_META[a.recommendation.decision];
  const research = job.research;
  return (
    <div className="space-y-6">
      {/* Verdict */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-6 p-5 sm:flex-row sm:items-center">
          <ScoreRing score={a.match.overallScore} label="AI match" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={d.tone} className="px-2 py-1 text-[13px]">{d.label}</Badge>
              <Badge tone="muted">Confidence: {a.match.confidence}</Badge>
              {a.legitimacy.assessment !== "looks_legitimate" && (
                <Badge tone={a.legitimacy.assessment === "suspicious" ? "danger" : "warning"} icon={<AlertOctagon className="size-3" />}>
                  {a.legitimacy.assessment === "suspicious" ? "Looks suspicious" : "Some concerns"}
                </Badge>
              )}
            </div>
            <p className="text-[14px] leading-relaxed text-fg-2">{a.recommendation.reasoning}</p>
            <p className="flex items-center gap-1.5 text-[12px] text-faint">
              <Bot className="size-3.5" /> AI analysis {timeAgo(job.analyzedAt)} · {research?.webEnabled ? `${research.sources.length} web sources consulted` : "listing only (web research off)"}
              <button onClick={onAnalyze} disabled={analyzing || !aiConfigured} className="ml-1 text-accent hover:underline disabled:opacity-50">{analyzing ? "re-analysing…" : "Re-analyse"}</button>
            </p>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Why this score" description="Weighted dimensions. Blockers cap the score at 39." />
          <div className="px-5 pb-5"><Breakdown rows={a.match.scoreBreakdown} /></div>
        </Card>
        <Card>
          <CardHeader title="Strengths & gaps" />
          <div className="space-y-4 px-5 pb-5">
            <ul className="space-y-2.5">
              {a.match.strengths.map((s, i) => (
                <li key={i} className="flex gap-2.5">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                  <div><div className="text-[13px] font-medium leading-snug">{s.point}</div><div className="text-[12.5px] leading-snug text-muted">{s.evidence}</div></div>
                </li>
              ))}
            </ul>
            <ul className="space-y-2.5 border-t border-border pt-4">
              {a.match.gaps.map((g, i) => (
                <li key={i} className="flex gap-2.5">
                  {g.severity === "blocker" ? <AlertOctagon className="mt-0.5 size-4 shrink-0 text-danger" /> : g.severity === "major" ? <XCircle className="mt-0.5 size-4 shrink-0 text-warning" /> : <MinusCircle className="mt-0.5 size-4 shrink-0 text-faint" />}
                  <div>
                    <div className="text-[13px] font-medium leading-snug">{g.point} <span className={cn("text-[11.5px] font-normal", g.severity === "blocker" ? "text-danger" : "text-muted")}>· {g.severity}</span></div>
                    <div className="text-[12.5px] leading-snug text-muted">{g.mitigation}</div>
                  </div>
                </li>
              ))}
              {!a.match.gaps.length && <li className="text-[12.5px] text-muted">No significant gaps identified.</li>}
            </ul>
          </div>
        </Card>
      </div>

      {(a.recommendation.improveChances.length > 0 || a.questionsForCandidate.length > 0) && (
        <div className="grid gap-6 lg:grid-cols-2">
          {a.recommendation.improveChances.length > 0 && (
            <Card>
              <CardHeader icon={<Lightbulb className="size-4" />} title="How to improve your chances" />
              <ul className="space-y-2 px-5 pb-5 text-[13px] leading-relaxed">
                {a.recommendation.improveChances.map((x, i) => <li key={i} className="flex gap-2"><span className="text-accent">→</span>{x}</li>)}
              </ul>
            </Card>
          )}
          {a.questionsForCandidate.length > 0 && (
            <Card>
              <CardHeader icon={<CircleHelp className="size-4" />} title="Questions for you" description="Answering these (in your profile) would make the assessment more certain." />
              <ul className="space-y-2 px-5 pb-5 text-[13px] leading-relaxed">
                {a.questionsForCandidate.map((x, i) => <li key={i} className="flex gap-2"><span className="text-warning">?</span>{x}</li>)}
              </ul>
            </Card>
          )}
        </div>
      )}

      <Card>
        <CardHeader title="Requirements check" description="Each requirement from the listing, checked against your profile." />
        <div className="grid gap-5 px-5 pb-5 lg:grid-cols-2">
          <Requirements title="Required" rows={a.requirements.required} />
          <Requirements title="Preferred" rows={a.requirements.preferred} />
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="The company" description={`${a.company.industry} · ${a.company.sizeAndStage}`} />
          <div className="space-y-4 px-5 pb-5">
            <p className="text-[13.5px] leading-relaxed text-fg-2">{a.company.summary}</p>
            <ul className="space-y-2.5">
              {a.company.facts.map((f, i) => (
                <li key={i} className="flex gap-2.5 text-[13px] leading-snug">
                  <span className="mt-0.5 shrink-0"><BasisBadge basis={f.basis} /></span>
                  <span>{f.statement} <SourceLinks urls={f.sources} /></span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
        <Card>
          <CardHeader title="The role" description={a.role.seniority} />
          <div className="space-y-3 px-5 pb-5">
            <p className="text-[13.5px] leading-relaxed text-fg-2">{a.role.summary}</p>
            <ul className="space-y-1.5 text-[13px] leading-snug">
              {a.role.responsibilities.map((r, i) => <li key={i} className="flex gap-2"><span className="text-faint">•</span>{r}</li>)}
            </ul>
            {a.role.teamContext && <p className="text-[12.5px] text-muted">{a.role.teamContext}</p>}
            <div className="flex flex-wrap gap-1 pt-1">{a.technologies.map((t) => <Badge key={t} tone="muted">{t}</Badge>)}</div>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Logistics & eligibility" description="Verified = stated in the listing or a cited source. Inferred = double-check before relying on it." />
        <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2 xl:grid-cols-4">
          <FactRow label="Location" fact={a.logistics.location} />
          <FactRow label="Arrangement" fact={a.logistics.workArrangement} />
          <FactRow label="Salary" fact={a.logistics.salary} />
          <FactRow label="Employment type" fact={a.logistics.employmentType} />
          <FactRow label="Visa sponsorship" fact={a.logistics.visaSponsorship} />
          <FactRow label="Work authorization" fact={a.logistics.workAuthorization} />
          <FactRow label="Relocation support" fact={a.logistics.relocationSupport} />
          <div className="rounded-lg border border-border p-3">
            <div className="mb-1 text-[11.5px] font-medium tracking-wide text-muted uppercase">Application asks for</div>
            <ul className="space-y-0.5 text-[13px]">{a.applicationRequirements.map((x, i) => <li key={i}>• {x}</li>)}</ul>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Callout tone={a.aiPolicy.mentioned ? "warning" : "neutral"} icon={<Bot className="size-4" />} title="Employer policy on AI use">
          {a.aiPolicy.details}
        </Callout>
        <Callout tone={a.legitimacy.assessment === "looks_legitimate" ? "success" : a.legitimacy.assessment === "suspicious" ? "danger" : "warning"} icon={a.legitimacy.assessment === "looks_legitimate" ? <ShieldCheck className="size-4" /> : <AlertOctagon className="size-4" />} title="Legitimacy check">
          {a.legitimacy.signals.join(" · ") || "No specific signals."}
        </Callout>
      </div>

      {research && research.sources.length > 0 && (
        <Card>
          <CardHeader icon={<BadgeCheck className="size-4" />} title="Research sources" description={`Pages the AI searched, fetched or cited on ${new Date(research.searchedAt).toLocaleDateString()}.`} />
          <ul className="grid gap-x-6 gap-y-1.5 px-5 pb-5 text-[12.5px] sm:grid-cols-2">
            {research.sources.map((s) => (
              <li key={s.url} className="min-w-0">
                <a href={s.url} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1.5 text-fg-2 hover:text-accent">
                  <ExternalLink className="size-3 shrink-0 text-faint" />
                  <span className="truncate">{s.title || s.url}</span>
                  <span className="shrink-0 text-faint">{hostOf(s.url)}</span>
                </a>
              </li>
            ))}
          </ul>
          {research.notes && (
            <details className="border-t border-border px-5 py-3 text-[12.5px]">
              <summary className="cursor-pointer font-medium text-muted hover:text-fg">Raw research notes</summary>
              <div className="prose-job mt-2 text-[12.5px]">{research.notes}</div>
            </details>
          )}
        </Card>
      )}

      {job.heuristic && (
        <details className="group">
          <summary className="cursor-pointer text-[13px] font-medium text-muted hover:text-fg">Show the quick rule-based pre-score for comparison (~{job.heuristic.score})</summary>
          <div className="mt-3"><HeuristicCard h={job.heuristic} /></div>
        </details>
      )}
    </div>
  );
}
