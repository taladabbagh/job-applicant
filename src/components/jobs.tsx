"use client";

import { AlertTriangle, Building2, Clock, Download, Globe2, Link2, MapPin, Radar, ShieldAlert, Star, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, useFetch } from "@/lib/client";
import { DECISION_META, formatSalary, sourceLabel, timeAgo } from "@/lib/format";
import { STATUS_META, type DiscoveryRun, type JobStatus, type JobSummary, type RiskFlag } from "@/lib/types";
import { useToast } from "./toast";
import { Badge, Button, cn, Dialog, Dot, Field, Input, ScoreChip, Textarea } from "./ui";

export function StatusPill({ status, className }: { status: JobStatus; className?: string }) {
  const m = STATUS_META[status];
  return (
    <Badge tone={m.tone === "neutral" ? "neutral" : m.tone} className={className} title={m.description}>
      <Dot tone={m.tone} />
      {m.label}
    </Badge>
  );
}

export function ArrangementBadge({ arrangement }: { arrangement: string }) {
  if (arrangement === "unknown") return null;
  const label = arrangement === "remote" ? "Remote" : arrangement === "hybrid" ? "Hybrid" : "On-site";
  return <Badge tone={arrangement === "remote" ? "accent" : "neutral"}>{label}</Badge>;
}

export function RiskIndicator({ flags }: { flags: RiskFlag[] }) {
  const serious = flags.filter((f) => f.level !== "info");
  if (!serious.length) return null;
  const danger = serious.some((f) => f.level === "danger");
  return (
    <span title={serious.map((f) => f.message).join("\n")} className={cn("inline-flex items-center gap-1 text-[12px] font-medium", danger ? "text-danger" : "text-warning")}>
      {danger ? <ShieldAlert className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
      <span className="sr-only sm:not-sr-only">{serious.length} flag{serious.length > 1 ? "s" : ""}</span>
    </span>
  );
}

export function JobRow({ job, selected, onSelect, onStar }: { job: JobSummary; selected?: boolean; onSelect?: (v: boolean) => void; onStar?: () => void }) {
  const salary = formatSalary(job);
  const skills = job.heuristic?.matchedSkills ?? [];
  const otherSources = job.links.filter((l) => l.kind === "listing").length;
  return (
    <div className={cn("group relative flex gap-3.5 px-4 py-3.5 transition-colors hover:bg-surface-2/60 sm:px-5", selected && "bg-accent-soft/40")}>
      {onSelect && (
        <input
          type="checkbox"
          aria-label={`Select ${job.title} at ${job.company}`}
          checked={!!selected}
          onChange={(e) => onSelect(e.target.checked)}
          className="relative z-10 mt-3 size-4 shrink-0 cursor-pointer accent-[var(--accent)]"
        />
      )}
      <ScoreChip ai={job.aiScore} heuristic={job.heuristic?.score} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link href={`/jobs/${job.id}`} className="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-fg after:absolute after:inset-0 hover:text-accent">
            {job.title}
          </Link>
          {job.aiDecision && <Badge tone={DECISION_META[job.aiDecision].tone}>{DECISION_META[job.aiDecision].label}</Badge>}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
          <span className="inline-flex items-center gap-1 font-medium text-fg-2">
            <Building2 className="size-3.5 text-faint" />
            {job.company}
          </span>
          {job.location && (
            <span className="inline-flex max-w-[22rem] items-center gap-1 truncate" title={job.location}>
              <MapPin className="size-3.5 shrink-0 text-faint" />
              <span className="truncate">{job.location}</span>
            </span>
          )}
          {salary && (
            <span className="inline-flex items-center gap-1">
              <Wallet className="size-3.5 text-faint" />
              {salary}
            </span>
          )}
          <span className="inline-flex items-center gap-1" title={`Posted ${job.postedAt?.slice(0, 10) ?? "unknown"}`}>
            <Clock className="size-3.5 text-faint" />
            {timeAgo(job.postedAt ?? job.discoveredAt)}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <ArrangementBadge arrangement={job.arrangement} />
          {skills.slice(0, 5).map((s) => (
            <Badge key={s} tone="muted">{s}</Badge>
          ))}
          {skills.length > 5 && <span className="text-[11.5px] text-faint">+{skills.length - 5}</span>}
          <RiskIndicator flags={job.riskFlags} />
        </div>
      </div>
      <div className="relative z-10 hidden shrink-0 flex-col items-end gap-2 sm:flex">
        <StatusPill status={job.status} />
        <div className="flex items-center gap-1.5 text-[11.5px] text-faint">
          <Globe2 className="size-3" />
          {sourceLabel(job.source)}
          {otherSources > 1 && <span title="Also found on other sources">+{otherSources - 1}</span>}
        </div>
      </div>
      {onStar && (
        <button
          aria-label={job.starred ? "Unstar" : "Star"}
          aria-pressed={job.starred}
          onClick={onStar}
          className={cn("relative z-10 self-start rounded-md p-1 transition", job.starred ? "text-warning" : "text-faint opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-warning")}
        >
          <Star className="size-4" fill={job.starred ? "currentColor" : "none"} />
        </button>
      )}
    </div>
  );
}

/** Starts discovery and shows live per-source progress. */
export function DiscoveryButton({ onDone, variant = "primary" }: { onDone?: () => void; variant?: "primary" | "secondary" }) {
  const toast = useToast();
  const [polling, setPolling] = useState(false);
  const { data, reload } = useFetch<{ current: DiscoveryRun | null; runs: DiscoveryRun[] }>("/api/discovery/run", { poll: polling ? 2000 : undefined });
  const running = !!data?.current;

  useEffect(() => {
    if (running && !polling) {
      const t = setTimeout(() => setPolling(true), 0);
      return () => clearTimeout(t);
    }
    if (!running && polling) {
      const t = setTimeout(() => {
        setPolling(false);
        const last = data?.runs[0];
        if (last) toast.success("Discovery finished", `${last.created} new jobs, ${last.updated} refreshed.`);
        onDone?.();
      }, 0);
      return () => clearTimeout(t);
    }
  }, [running, polling, data, toast, onDone]);

  const start = async () => {
    try {
      await api("/api/discovery/run", { body: {} });
      setPolling(true);
      reload();
    } catch (e) {
      toast.error("Could not start discovery", (e as Error).message);
    }
  };
  const done = data?.current?.results.length ?? 0;
  return (
    <Button variant={variant} icon={<Radar className="size-4" />} loading={running} onClick={start} disabled={running}>
      {running ? `Searching… ${done ? `(${done} sources)` : ""}` : "Find new jobs"}
    </Button>
  );
}

export function ImportJobDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [location, setLocation] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ id: number; outcome: string; method: string }>("/api/jobs/import", { body: { url: url || undefined, text: text || undefined, title: title || undefined, company: company || undefined, location: location || undefined } });
      toast.success(r.outcome === "created" ? "Job imported" : "Already tracked: updated it", `Read via ${r.method}.`);
      onClose();
      router.push(`/jobs/${r.id}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      wide
      title="Import a job"
      description="For listings found elsewhere: LinkedIn, Wellfound, Bayt, a company website, a recruiter email."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={submit} icon={<Download className="size-4" />} disabled={!url && !text}>Import</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Job URL" hint="Greenhouse, Lever and Ashby links use the official API. Other pages are read once via their schema.org job data.">
          {(id) => <Input id={id} type="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />}
        </Field>
        <div className="flex items-center gap-3 text-[12px] text-faint">
          <span className="h-px flex-1 bg-border" />
          and/or paste the description (required for LinkedIn and other sites that block automated access)
          <span className="h-px flex-1 bg-border" />
        </div>
        <Field label="Job description text">
          {(id) => <Textarea id={id} rows={7} placeholder="Paste the full job description…" value={text} onChange={(e) => setText(e.target.value)} />}
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Title (optional)">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
          <Field label="Company (optional)">{(id) => <Input id={id} value={company} onChange={(e) => setCompany(e.target.value)} />}</Field>
          <Field label="Location (optional)">{(id) => <Input id={id} value={location} onChange={(e) => setLocation(e.target.value)} />}</Field>
        </div>
        {err && (
          <p role="alert" className="flex gap-2 rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger">
            <Link2 className="mt-0.5 size-4 shrink-0" />
            {err}
          </p>
        )}
      </div>
    </Dialog>
  );
}
