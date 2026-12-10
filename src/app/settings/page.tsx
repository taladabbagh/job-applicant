"use client";

import { Bot, CheckCircle2, Globe, HardDrive, Lock, ShieldCheck, Sparkles, XCircle } from "lucide-react";
import { Page, PageHeader } from "@/components/shell";
import { Badge, Callout, Card, CardHeader, Skeleton } from "@/components/ui";
import { useFetch } from "@/lib/client";
import type { AppStatus } from "@/lib/types";

function Row({ ok, label, detail }: { ok: boolean; label: string; detail: React.ReactNode }) {
  return (
    <li className="flex gap-3 py-3">
      {ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-faint" />}
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium">{label}</div>
        <div className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{detail}</div>
      </div>
    </li>
  );
}

const Code = ({ children }: { children: React.ReactNode }) => <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[12px] text-fg-2">{children}</code>;

export default function SettingsPage() {
  const { data } = useFetch<AppStatus>("/api/status");
  const { data: stats } = useFetch<{ aiUsage: { calls: number; input: number; output: number } }>("/api/stats");

  return (
    <Page className="max-w-4xl">
      <PageHeader title="Settings" description="Integrations, privacy and the rules the assistant follows. Configuration lives in .env.local; restart the app after changing it." />
      {!data ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader icon={<Sparkles className="size-4" />} title="Integrations" />
            <ul className="divide-y divide-border px-5 pb-2">
              <Row
                ok={data.aiConfigured}
                label={`AI analysis & drafting (${data.aiModel})`}
                detail={data.aiConfigured ? <>Connected. Web research is <b>{data.webResearch ? "on" : "off"}</b> (<Code>AI_WEB_RESEARCH</Code>).</> : <>Run <Code>ant auth login</Code> or set <Code>ANTHROPIC_API_KEY</Code> in <Code>.env.local</Code>. Without it you still get discovery, pre-scores, tracking and baseline CVs.</>}
              />
              <Row ok={data.adzuna} label="Adzuna (Europe)" detail={<>Free key from developer.adzuna.com → <Code>ADZUNA_APP_ID</Code> + <Code>ADZUNA_APP_KEY</Code>.</>} />
              <Row ok={data.jsearch} label="JSearch: LinkedIn / Indeed / Glassdoor / Bayt via Google for Jobs" detail={<>RapidAPI key → <Code>JSEARCH_API_KEY</Code>. The compliant way to cover those boards without scraping them.</>} />
              <Row ok label={`Browser assistant (${data.browserChannel})`} detail={<>Uses your installed Chrome or Edge with a separate profile in <Code>data/browser-profile</Code>. Change with <Code>BROWSER_CHANNEL</Code>.</>} />
            </ul>
          </Card>

          <Card>
            <CardHeader icon={<Lock className="size-4" />} title="Privacy" />
            <div className="space-y-3 px-5 pb-5 text-[13px] leading-relaxed text-fg-2">
              <p className="flex gap-2.5"><HardDrive className="mt-0.5 size-4 shrink-0 text-muted" />Everything is stored locally in <Code>data/</Code> (SQLite database, generated documents, browser profile). The folder, your CV in <Code>reference/</Code>, and <Code>.env*</Code> files are git-ignored.</p>
              <p className="flex gap-2.5"><Bot className="mt-0.5 size-4 shrink-0 text-muted" />When AI is used, your profile and the job listing are sent to the Claude API. Your email and phone are stripped first; they&rsquo;re added locally to documents and forms.</p>
              <p className="flex gap-2.5"><Globe className="mt-0.5 size-4 shrink-0 text-muted" />Job sources are contacted with an honest User-Agent, low volume and spaced requests. No logins, no scraping of sites that prohibit it.</p>
              {stats && <p className="text-[12.5px] text-muted">AI usage so far: {stats.aiUsage.calls} calls · {stats.aiUsage.input.toLocaleString()} input / {stats.aiUsage.output.toLocaleString()} output tokens.</p>}
            </div>
          </Card>

          <Card>
            <CardHeader icon={<ShieldCheck className="size-4" />} title="Rules the assistant always follows" />
            <ul className="space-y-2.5 px-5 pb-5 text-[13px] leading-relaxed">
              {[
                "Never submits an application. Final Submit/Apply is always clicked by you.",
                "Never ticks consent, legal-declaration or certification boxes, and never answers EEO, work-authorization or salary dropdowns on your behalf.",
                "Never tries to solve or bypass CAPTCHAs or bot protection. It stops and tells you.",
                "Never invents experience, skills, metrics or qualifications. Drafts are checked against your profile and anything unsupported is flagged.",
                "Every analysis separates verified facts (with source links) from inferences and unknowns.",
                "Scores are calibrated and explained, not inflated. A missing hard requirement lowers the score.",
                "Respects employer AI policies when they publish one (surfaced from the ATS and research), and doesn't try to disguise AI assistance.",
              ].map((r) => (
                <li key={r} className="flex gap-2.5"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-accent" />{r}</li>
              ))}
            </ul>
          </Card>

          <Callout tone="neutral" title="Need more sources?">
            Add any company that uses Greenhouse, Lever, Ashby, Workable or SmartRecruiters on the <a className="text-accent underline" href="/sources">Sources</a> page. For everything else (LinkedIn, Wellfound, Bayt, recruiter emails) use <Badge tone="muted">Import job</Badge>.
          </Callout>
        </div>
      )}
    </Page>
  );
}
