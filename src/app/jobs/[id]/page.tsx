"use client";

import { AlertTriangle, ArrowLeft, Ban, Building2, CalendarClock, CheckCircle2, Clock, Copy, ExternalLink, FileText, Globe2, MapPin, ShieldAlert, Sparkles, Star, Trash2, Trophy, Wallet, XCircle } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AnalysisView } from "@/components/job-analysis";
import { ApplicationView } from "@/components/job-application";
import { ArrangementBadge, StatusPill } from "@/components/jobs";
import { Page } from "@/components/shell";
import { useToast } from "@/components/toast";
import { Badge, Button, Callout, Card, CardHeader, cn, Dialog, ErrorState, Field, IconButton, Input, Select, Skeleton, Tabs, Textarea } from "@/components/ui";
import { api, ClientApiError, useFetch } from "@/lib/client";
import { formatDate, formatSalary, sourceLabel, timeAgo } from "@/lib/format";
import type { QueueItem } from "@/lib/queue";
import { STATUS_META, type AppStatus, type Job, type JobEvent, type JobStatus, type Materials } from "@/lib/types";

interface Detail {
  job: Job;
  events: JobEvent[];
  materials: Materials | null;
  versions: { version: number; createdAt: string; generatedBy: string; approved: boolean }[];
  conflicts: { id: number; title: string; company: string; status: JobStatus }[];
  transitions: JobStatus[];
}

type TabId = "analysis" | "description" | "application" | "activity";

function ActivityView({ d, onChanged }: { d: Detail; onChanged: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const { job } = d;
  const [notes, setNotes] = useState(job.notes);
  const [applyUrl, setApplyUrl] = useState(job.applyUrl ?? "");
  const patch = async (body: Record<string, unknown>, msg?: string) => {
    try {
      await api(`/api/jobs/${job.id}`, { method: "PATCH", body });
      if (msg) toast.success(msg);
      onChanged();
    } catch (e) {
      toast.error("Could not save", (e as Error).message);
    }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        <CardHeader title="Timeline" description="Everything that happened with this job." />
        <ol className="space-y-4 px-5 pb-5">
          {d.events.map((e) => (
            <li key={e.id} className="relative pl-5 text-[13px] before:absolute before:top-1.5 before:left-0 before:size-2 before:rounded-full before:bg-accent/70 after:absolute after:top-4 after:bottom-[-14px] after:left-[3.5px] after:w-px after:bg-border last:after:hidden">
              <div className="leading-snug">{e.message}</div>
              <div className="mt-0.5 text-[11.5px] text-faint" title={new Date(e.at).toLocaleString()}>{timeAgo(e.at)} · {e.type}</div>
            </li>
          ))}
        </ol>
      </Card>
      <div className="space-y-6">
        <Card>
          <CardHeader title="Notes & follow-up" />
          <div className="space-y-4 px-5 pb-5">
            <Field label="Private notes" hint="Saved when you leave the field.">
              {(id) => <Textarea id={id} rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== job.notes && patch({ notes }, "Notes saved")} placeholder="Recruiter name, referral, interview prep…" />}
            </Field>
            <Field label="Follow-up date">
              {(id) => (
                <div className="flex gap-2">
                  <Input id={id} type="date" value={job.followUpAt?.slice(0, 10) ?? ""} onChange={(e) => patch({ followUpAt: e.target.value ? new Date(e.target.value).toISOString() : null }, "Follow-up updated")} className="w-48" />
                  {job.followUpAt && <Button variant="ghost" onClick={() => patch({ followUpAt: null })}>Clear</Button>}
                </div>
              )}
            </Field>
            <Field label="Application URL" hint="Where you apply (used by the browser assistant).">
              {(id) => <Input id={id} type="url" value={applyUrl} onChange={(e) => setApplyUrl(e.target.value)} onBlur={() => applyUrl !== (job.applyUrl ?? "") && patch({ applyUrl }, "Apply URL saved")} />}
            </Field>
          </div>
        </Card>
        <Card>
          <CardHeader title="Where it was found" description="Every listing of this job across sources." />
          <ul className="space-y-1.5 px-5 pb-5 text-[13px]">
            {job.links.map((l) => (
              <li key={l.url}>
                <a href={l.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 text-fg-2 hover:text-accent">
                  <ExternalLink className="size-3.5 text-faint" />{l.label}
                </a>
              </li>
            ))}
            <li className="pt-2 text-[12px] text-muted">First seen {formatDate(job.discoveredAt)} · last seen in source {timeAgo(job.lastSeenAt)}</li>
          </ul>
        </Card>
        <Button
          variant="danger"
          icon={<Trash2 className="size-4" />}
          onClick={async () => {
            if (!confirm("Delete this job and all its materials permanently?")) return;
            await api(`/api/jobs/${job.id}`, { method: "DELETE" });
            router.push("/jobs");
          }}
        >
          Delete job
        </Button>
      </div>
    </div>
  );
}

function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { data, error, reload } = useFetch<Detail>(`/api/jobs/${id}`);
  const { data: status } = useFetch<AppStatus & { profileName: string }>("/api/status");
  const [tab, setTab] = useState<TabId>((params.get("tab") as TabId) || "analysis");
  const [analyzing, setAnalyzing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<Detail["conflicts"] | null>(null);

  // Poll the analysis queue while this job is being analysed.
  const { data: queue } = useFetch<{ queue: QueueItem[] }>(analyzing ? "/api/queue" : null, { poll: analyzing ? 2500 : undefined });
  useEffect(() => {
    const item = queue?.queue.filter((q) => q.jobId === Number(id)).at(-1);
    if (!analyzing || !item || item.state === "queued" || item.state === "running") return;
    const t = setTimeout(() => {
      setAnalyzing(false);
      if (item.state === "error") toast.error("Analysis failed", item.error);
      else toast.success("Analysis complete");
      reload();
    }, 0);
    return () => clearTimeout(t);
  }, [queue, analyzing, id, reload, toast]);

  const changeTab = (t: TabId) => {
    setTab(t);
    router.replace(`/jobs/${id}?tab=${t}`, { scroll: false });
  };

  const analyze = async () => {
    try {
      await api(`/api/jobs/${id}/analyze`, { body: {} });
      setAnalyzing(true);
      changeTab("analysis");
    } catch (e) {
      toast.error("Cannot analyse", (e as Error).message);
    }
  };

  const move = async (next: JobStatus, confirmDuplicate = false) => {
    setBusy(next);
    try {
      await api(`/api/jobs/${id}/status`, { body: { status: next, confirmDuplicate } });
      setConflicts(null);
      toast.success(`Moved to ${STATUS_META[next].label}`);
      if (next === "approved") changeTab("application");
      reload();
    } catch (e) {
      if (e instanceof ClientApiError && e.status === 409) setConflicts((e.data as { conflicts: Detail["conflicts"] }).conflicts);
      else toast.error("Could not change status", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const star = async () => {
    if (!data) return;
    await api(`/api/jobs/${id}`, { method: "PATCH", body: { starred: !data.job.starred } });
    reload();
  };

  if (error) return <Page><ErrorState message={error} onRetry={reload} /></Page>;
  if (!data)
    return (
      <Page>
        <Skeleton className="mb-3 h-4 w-24" />
        <Skeleton className="mb-2 h-8 w-2/3" />
        <Skeleton className="mb-8 h-4 w-1/2" />
        <Skeleton className="h-96 rounded-xl" />
      </Page>
    );

  const { job } = data;
  const aiConfigured = !!status?.aiConfigured;
  const salary = formatSalary(job);
  const serious = job.riskFlags.filter((f) => f.level !== "info");
  const infoFlags = job.riskFlags.filter((f) => f.level === "info");

  const primary = (() => {
    switch (job.status) {
      case "discovered":
        return aiConfigured
          ? <Button variant="primary" icon={<Sparkles className="size-4" />} loading={analyzing} onClick={analyze}>Analyze with AI</Button>
          : <Button variant="primary" icon={<CheckCircle2 className="size-4" />} loading={busy === "approved"} onClick={() => move("approved")}>Approve</Button>;
      case "analyzed":
        return <Button variant="primary" icon={<CheckCircle2 className="size-4" />} loading={busy === "approved"} onClick={() => move("approved")}>Approve: prepare application</Button>;
      case "approved":
      case "preparing":
      case "ready_for_review":
        return <Button variant="primary" icon={<FileText className="size-4" />} onClick={() => changeTab("application")}>{job.status === "ready_for_review" ? "Review drafts" : "Prepare materials"}</Button>;
      case "awaiting_submission":
        return <Button variant="primary" icon={<Globe2 className="size-4" />} onClick={() => changeTab("application")}>Submit it yourself</Button>;
      case "submitted":
        return <Button variant="primary" icon={<CalendarClock className="size-4" />} loading={busy === "interview"} onClick={() => move("interview")}>Got an interview</Button>;
      case "interview":
        return <Button variant="primary" icon={<Trophy className="size-4" />} loading={busy === "offer"} onClick={() => move("offer")}>Got an offer</Button>;
      default:
        return null;
    }
  })();

  return (
    <Page>
      <Link href="/jobs" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-fg">
        <ArrowLeft className="size-4" /> Jobs
      </Link>

      <header className="mb-6 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <StatusPill status={job.status} />
            <ArrangementBadge arrangement={job.arrangement} />
            <Badge tone="muted" icon={<Globe2 className="size-3" />}>{sourceLabel(job.source)}</Badge>
            {job.meta?.importedManually ? <Badge tone="muted">Imported</Badge> : null}
          </div>
          <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.025em] text-balance">{job.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13.5px] text-muted">
            <span className="inline-flex items-center gap-1.5 font-medium text-fg-2"><Building2 className="size-4 text-faint" />{job.company}</span>
            {job.location && <span className="inline-flex items-center gap-1.5"><MapPin className="size-4 text-faint" />{job.location.length > 90 ? `${job.location.slice(0, 90)}…` : job.location}</span>}
            {salary && <span className="inline-flex items-center gap-1.5"><Wallet className="size-4 text-faint" />{salary}</span>}
            <span className="inline-flex items-center gap-1.5"><Clock className="size-4 text-faint" />Posted {timeAgo(job.postedAt ?? job.discoveredAt)}</span>
            {/^https?:/.test(job.url) && (
              <a href={job.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 font-medium text-accent hover:underline">
                Original listing <ExternalLink className="size-3.5" />
              </a>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <IconButton label={job.starred ? "Unstar" : "Star"} onClick={star} className={job.starred ? "text-warning" : ""}>
            <Star className="size-4" fill={job.starred ? "currentColor" : "none"} />
          </IconButton>
          {data.transitions.length > 0 && (
            <Select aria-label="Move to status" value="" onChange={(e) => e.target.value && move(e.target.value as JobStatus)} className="w-auto">
              <option value="">Move to…</option>
              {data.transitions.filter((t) => t !== "submitted" || job.status === "awaiting_submission" || job.status === "rejected").map((t) => (
                <option key={t} value={t}>{STATUS_META[t].label}</option>
              ))}
            </Select>
          )}
          {["discovered", "analyzed", "approved"].includes(job.status) && (
            <Button icon={<Ban className="size-4" />} loading={busy === "dismissed"} onClick={() => move("dismissed")}>Dismiss</Button>
          )}
          {job.status === "submitted" || job.status === "interview" ? (
            <Button icon={<XCircle className="size-4" />} loading={busy === "rejected"} onClick={() => move("rejected")}>Rejected</Button>
          ) : null}
          {primary}
        </div>
      </header>

      <div className="mb-6 space-y-3">
        {data.conflicts.length > 0 && !["submitted", "interview", "offer", "rejected"].includes(job.status) && (
          <Callout tone="warning" icon={<Copy className="size-4" />} title="You may already be applying to this role">
            {data.conflicts.map((c) => (
              <span key={c.id} className="mr-3">
                <Link className="underline" href={`/jobs/${c.id}`}>{c.title}</Link> ({STATUS_META[c.status].label})
              </span>
            ))}
          </Callout>
        )}
        {serious.length > 0 && (
          <Callout tone={serious.some((f) => f.level === "danger") ? "danger" : "warning"} icon={<ShieldAlert className="size-4" />} title="Listing checks">
            <ul className="space-y-0.5">{serious.map((f) => <li key={f.code}>• {f.message}</li>)}</ul>
          </Callout>
        )}
        {infoFlags.length > 0 && (
          <Callout tone="neutral" icon={<AlertTriangle className="size-4" />}>
            {infoFlags.map((f) => f.message).join(" ")}
          </Callout>
        )}
      </div>

      <Tabs
        value={tab}
        onChange={changeTab}
        tabs={[
          { id: "analysis", label: "Analysis", badge: job.analysis ? <Badge tone="accent">{job.analysis.match.overallScore}</Badge> : job.heuristic ? <span className="text-[11.5px] text-faint">~{job.heuristic.score}</span> : undefined },
          { id: "description", label: "Description" },
          { id: "application", label: "Application", badge: data.materials ? <Badge tone={data.materials.approved ? "success" : "warning"}>{data.materials.approved ? "approved" : "draft"}</Badge> : undefined },
          { id: "activity", label: "Activity", badge: <span className="text-[11.5px] text-faint">{data.events.length}</span> },
        ]}
      />
      <div className={cn("mt-6 animate-fade-up")} key={tab}>
        {tab === "analysis" && <AnalysisView job={job} onAnalyze={analyze} analyzing={analyzing} aiConfigured={aiConfigured} />}
        {tab === "description" && (
          <Card className="p-6 sm:p-8">
            {job.meta?.descriptionIsSnippet ? <Callout tone="info" className="mb-4">This source only provides a snippet. Open the original listing for the full text.</Callout> : null}
            <div className="prose-job mx-auto max-w-3xl">{job.description || "No description available."}</div>
          </Card>
        )}
        {tab === "application" && (
          ["discovered", "analyzed", "dismissed"].includes(job.status) && !data.materials ? (
            <Card className="p-8 text-center">
              <h3 className="text-[15px] font-semibold">Decide first</h3>
              <p className="mx-auto mt-1 max-w-md text-[13px] text-muted">Approve this job to start preparing a tailored application. Approving does not apply to anything; it only tells the assistant this one is worth the effort.</p>
              <Button className="mt-4" variant="primary" icon={<CheckCircle2 className="size-4" />} loading={busy === "approved"} onClick={() => move("approved")} disabled={job.status === "dismissed"}>Approve this job</Button>
            </Card>
          ) : (
            <ApplicationView job={job} materials={data.materials} versions={data.versions} aiConfigured={aiConfigured} onChanged={reload} candidateName={status?.profileName} />
          )
        )}
        {tab === "activity" && <ActivityView d={data} onChanged={reload} />}
      </div>

      <Dialog
        open={!!conflicts}
        onClose={() => setConflicts(null)}
        title="Possible duplicate application"
        description="You already have this company and a similar role in progress or submitted."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConflicts(null)}>Cancel</Button>
            <Button variant="primary" loading={busy === "approved"} onClick={() => move("approved", true)}>Approve anyway</Button>
          </>
        }
      >
        <ul className="space-y-2 text-[13.5px]">
          {conflicts?.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
              <Link href={`/jobs/${c.id}`} className="font-medium hover:text-accent">{c.title}</Link>
              <StatusPill status={c.status} />
            </li>
          ))}
        </ul>
      </Dialog>
    </Page>
  );
}

export default function JobPage() {
  return (
    <Suspense fallback={<Page><Skeleton className="h-96 rounded-xl" /></Page>}>
      <JobDetail />
    </Suspense>
  );
}
