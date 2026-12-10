"use client";

import { ArrowRight, BellRing, CircleHelp, ClipboardCheck, Download, FileSearch, Inbox, Send, Sparkles, Trophy } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BarList, Columns, Funnel } from "@/components/charts";
import { DiscoveryButton, ImportJobDialog, JobRow, StatusPill } from "@/components/jobs";
import { Page, PageHeader } from "@/components/shell";
import { Button, Card, CardHeader, EmptyState, ErrorState, Meter, Skeleton } from "@/components/ui";
import { useFetch } from "@/lib/client";
import { formatDate, sourceLabel, timeAgo } from "@/lib/format";
import type { MissingInfo } from "@/lib/profile-schema";
import { STATUS_META, type DiscoveryRun, type JobEvent, type JobStatus, type JobSummary } from "@/lib/types";

interface Stats {
  byStatus: Record<string, number>;
  bySource: { source: string; n: number }[];
  histogram: { bucket: number; n: number; ai: number }[];
  byCategory: { category: string; n: number }[];
  weekly: { wk: string; day: string; n: number }[];
  followUps: { id: number; title: string; company: string; follow_up_at: string; status: JobStatus }[];
  total: number;
  top: JobSummary[];
  toReview: JobSummary[];
  recent: (JobEvent & { title: string; company: string })[];
  lastRun: DiscoveryRun | null;
  profile: { name: string; completeness: number; missing: MissingInfo[] };
  aiUsage: { calls: number; input: number; output: number };
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function Kpi({ label, value, hint, icon, href, emphasis }: { label: string; value: number; hint: string; icon: React.ReactNode; href: string; emphasis?: boolean }) {
  return (
    <Link href={href} className="group rounded-xl border border-border bg-surface p-4 shadow-[var(--shadow-sm)] transition hover:border-border-strong hover:shadow-[var(--shadow-md)]">
      <div className="flex items-center justify-between text-[12.5px] text-muted">
        {label}
        <span className={emphasis && value > 0 ? "text-warning" : "text-faint group-hover:text-accent"}>{icon}</span>
      </div>
      <div className="tabular mt-2 text-[28px] leading-none font-semibold tracking-tight">{value}</div>
      <div className="mt-1.5 text-[12px] text-muted">{hint}</div>
    </Link>
  );
}

export default function Dashboard() {
  const { data, error, loading, reload } = useFetch<Stats>("/api/stats");
  const [importOpen, setImportOpen] = useState(false);
  const s = data?.byStatus ?? {};
  const active = ["approved", "preparing", "ready_for_review"].reduce((a, k) => a + (s[k] ?? 0), 0);
  const firstName = data?.profile.name.split(" ")[0];

  return (
    <Page>
      <PageHeader
        eyebrow={data && new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
        title={data ? `${greeting()}${firstName ? `, ${firstName}` : ""}` : "Dashboard"}
        description="Here is where your search stands. The assistant finds, researches and drafts; every decision and submission stays with you."
        actions={
          <>
            <Button icon={<Download className="size-4" />} onClick={() => setImportOpen(true)}>Import job</Button>
            <DiscoveryButton onDone={reload} />
          </>
        }
      />
      <ImportJobDialog open={importOpen} onClose={() => setImportOpen(false)} />

      {error && <ErrorState message={error} onRetry={reload} />}

      {loading && !data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
          <Skeleton className="h-80 rounded-xl sm:col-span-2 xl:col-span-3" />
          <Skeleton className="h-80 rounded-xl sm:col-span-2" />
        </div>
      ) : data && data.total === 0 ? (
        <Card>
          <EmptyState
            icon={<Inbox className="size-5" />}
            title="No jobs yet"
            action={<DiscoveryButton onDone={reload} />}
          >
            Run your first discovery. The assistant searches company career pages and public job boards across Europe, the UAE and remote-friendly companies, then pre-scores each listing against your profile.
          </EmptyState>
        </Card>
      ) : data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Kpi label="New to review" value={(s.discovered ?? 0) + (s.analyzed ?? 0)} hint={`${s.analyzed ?? 0} analysed by AI`} icon={<FileSearch className="size-4" />} href="/jobs?status=discovered,analyzed" />
            <Kpi label="In preparation" value={active} hint="Approved → drafts" icon={<Sparkles className="size-4" />} href="/pipeline" />
            <Kpi label="Awaiting your submission" value={s.awaiting_submission ?? 0} hint="Ready for you to send" icon={<ClipboardCheck className="size-4" />} href="/jobs?status=awaiting_submission" emphasis />
            <Kpi label="Submitted" value={s.submitted ?? 0} hint="By you" icon={<Send className="size-4" />} href="/jobs?status=submitted" />
            <Kpi label="Interviews & offers" value={(s.interview ?? 0) + (s.offer ?? 0)} hint={`${s.offer ?? 0} offer${s.offer === 1 ? "" : "s"}`} icon={<Trophy className="size-4" />} href="/jobs?status=interview,offer" />
          </div>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="space-y-6">
              <Card>
                <CardHeader
                  title="Best new matches"
                  description="Highest-scoring jobs you haven't decided on yet. Solid scores are AI analyses; ~ scores are quick rule-based estimates."
                  actions={<Link href="/jobs" className="inline-flex items-center gap-1 text-[13px] font-medium text-accent hover:underline">All jobs <ArrowRight className="size-3.5" /></Link>}
                />
                <div className="divide-y divide-border border-t border-border">
                  {data.top.length ? data.top.map((j) => <JobRow key={j.id} job={j} />) : <EmptyState title="Nothing new to review" className="py-8">Run discovery or lower your filters.</EmptyState>}
                </div>
              </Card>

              <div className="grid gap-6 md:grid-cols-2">
                <Card>
                  <CardHeader title="Match score distribution" description="Active jobs by best available score (AI, else pre-score)." />
                  <div className="px-5 pb-5">
                    <Columns
                      ariaLabel="Number of jobs per score range"
                      highlightFrom={6}
                      data={Array.from({ length: 10 }, (_, b) => {
                        const row = data.histogram.find((h) => h.bucket === b);
                        return { key: String(b), label: `${b * 10}`, value: row?.n ?? 0, detail: `score ${b * 10}–${b * 10 + 9}${row?.ai ? `, ${row.ai} AI-analysed` : ""}` };
                      })}
                    />
                    <p className="mt-3 text-[12px] text-muted">Scores of 60+ are highlighted. Treat ~ scores as triage only.</p>
                  </div>
                </Card>
                <Card>
                  <CardHeader title="Pipeline" description="Where every job currently sits." />
                  <div className="px-5 pb-5">
                    <Funnel
                      stages={(["discovered", "analyzed", "approved", "preparing", "ready_for_review", "awaiting_submission", "submitted", "interview", "offer"] as JobStatus[]).map((k) => ({
                        key: k, label: STATUS_META[k].label, value: s[k] ?? 0, href: `/jobs?status=${k}`,
                      }))}
                    />
                  </div>
                </Card>
                <Card>
                  <CardHeader title="Where jobs come from" description="Listings per source (after de-duplication)." />
                  <div className="px-5 pb-5">
                    <BarList data={data.bySource.slice(0, 8).map((x) => ({ key: x.source, label: sourceLabel(x.source), value: x.n, href: `/jobs?source=${x.source}` }))} />
                  </div>
                </Card>
                <Card>
                  <CardHeader title="Role mix" description="Active jobs by role family." />
                  <div className="px-5 pb-5">
                    <BarList data={data.byCategory.slice(0, 7).map((x) => ({ key: x.category, label: x.category, value: x.n }))} />
                  </div>
                </Card>
              </div>
            </div>

            <div className="space-y-6">
              <Card>
                <CardHeader title="Needs your attention" icon={<BellRing className="size-4" />} />
                <div className="space-y-1 px-3 pb-3">
                  {data.toReview.map((j) => (
                    <Link key={j.id} href={`/jobs/${j.id}?tab=application`} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-medium">{j.title}</div>
                        <div className="truncate text-[12px] text-muted">{j.company}</div>
                      </div>
                      <StatusPill status={j.status} />
                    </Link>
                  ))}
                  {data.followUps.map((f) => (
                    <Link key={`f${f.id}`} href={`/jobs/${f.id}?tab=activity`} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-medium">Follow up: {f.company}</div>
                        <div className="truncate text-[12px] text-muted">{f.title}</div>
                      </div>
                      <span className={new Date(f.follow_up_at) < new Date() ? "text-[12px] font-medium text-warning" : "text-[12px] text-muted"}>{formatDate(f.follow_up_at)}</span>
                    </Link>
                  ))}
                  {!data.toReview.length && !data.followUps.length && <p className="px-2 py-4 text-[13px] text-muted">You&rsquo;re all caught up.</p>}
                </div>
              </Card>

              <Card>
                <CardHeader
                  title="Your profile"
                  description="Everything generated is grounded in it."
                  actions={<Link href="/profile" className="text-[13px] font-medium text-accent hover:underline">Edit</Link>}
                />
                <div className="space-y-3 px-5 pb-5">
                  <div className="flex items-center gap-3">
                    <Meter value={data.profile.completeness} tone="accent" />
                    <span className="tabular text-[13px] font-medium">{data.profile.completeness}%</span>
                  </div>
                  {data.profile.missing.slice(0, 3).map((m) => (
                    <Link key={m.key} href={`/profile#${m.key}`} className="flex gap-2.5 rounded-lg border border-border px-3 py-2.5 hover:border-border-strong">
                      <CircleHelp className={m.severity === "important" ? "mt-0.5 size-4 shrink-0 text-warning" : "mt-0.5 size-4 shrink-0 text-faint"} />
                      <div>
                        <div className="text-[13px] font-medium leading-snug">{m.question}</div>
                        <div className="mt-0.5 text-[12px] leading-snug text-muted">{m.why}</div>
                      </div>
                    </Link>
                  ))}
                  {data.profile.missing.length > 3 && <p className="text-[12px] text-muted">+{data.profile.missing.length - 3} more questions on your profile page.</p>}
                </div>
              </Card>

              <Card>
                <CardHeader title="Discovery volume" description="New listings found per week." />
                <div className="px-5 pb-5">
                  <Columns height={80} ariaLabel="Jobs discovered per week" data={data.weekly.map((w) => ({ key: w.wk, label: w.day.slice(5), value: w.n, detail: `week of ${w.day}` }))} />
                  {data.lastRun && (
                    <p className="mt-3 text-[12px] text-muted">
                      Last run {timeAgo(data.lastRun.startedAt)}: {data.lastRun.created} new, {data.lastRun.updated} refreshed
                      {data.lastRun.results.filter((r) => r.error && !r.error.startsWith("Not configured")).length > 0 && (
                        <> · <Link href="/sources" className="text-warning underline">some sources had errors</Link></>
                      )}
                    </p>
                  )}
                </div>
              </Card>

              <Card>
                <CardHeader title="Recent activity" />
                <ol className="space-y-3 px-5 pb-5">
                  {data.recent.length ? (
                    data.recent.map((e) => (
                      <li key={e.id} className="relative pl-4 text-[12.5px] before:absolute before:top-1.5 before:left-0 before:size-1.5 before:rounded-full before:bg-border-strong">
                        <Link href={`/jobs/${e.jobId}`} className="font-medium text-fg hover:text-accent">{e.company}</Link>
                        <span className="text-muted"> · {e.message}</span>
                        <div className="text-[11.5px] text-faint">{timeAgo(e.at)}</div>
                      </li>
                    ))
                  ) : (
                    <li className="text-[13px] text-muted">No activity yet.</li>
                  )}
                </ol>
              </Card>
            </div>
          </div>
        </div>
      ) : null}
    </Page>
  );
}
