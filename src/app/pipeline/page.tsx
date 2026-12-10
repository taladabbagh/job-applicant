"use client";

import { CalendarClock, GripVertical, Info } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Page, PageHeader } from "@/components/shell";
import { useToast } from "@/components/toast";
import { cn, Dot, ErrorState, ScoreChip, Skeleton } from "@/components/ui";
import { api, useFetch } from "@/lib/client";
import { formatDate, timeAgo } from "@/lib/format";
import { STATUS_META, type JobStatus, type JobSummary } from "@/lib/types";

const COLUMNS: JobStatus[] = ["analyzed", "approved", "preparing", "ready_for_review", "awaiting_submission", "submitted", "interview", "offer", "rejected"];

export default function PipelinePage() {
  const toast = useToast();
  const { data, error, reload, setData } = useFetch<JobSummary[]>(`/api/jobs?status=${COLUMNS.join(",")}&sort=newest`);
  const [dragId, setDragId] = useState<number | null>(null);
  const [over, setOver] = useState<JobStatus | null>(null);

  const drop = async (status: JobStatus) => {
    setOver(null);
    const job = data?.find((j) => j.id === dragId);
    setDragId(null);
    if (!job || job.status === status || !data) return;
    const prev = data;
    setData(data.map((j) => (j.id === job.id ? { ...j, status } : j))); // optimistic
    try {
      await api(`/api/jobs/${job.id}/status`, { body: { status } });
      toast.success(`${job.company}: ${STATUS_META[status].label}`);
      reload();
    } catch (e) {
      setData(prev);
      toast.error("Move not allowed", (e as Error).message);
    }
  };

  return (
    <Page className="max-w-none">
      <PageHeader
        title="Pipeline"
        description="Your applications by stage. Drag a card to move it; the app only allows moves that make sense (e.g. only you can mark an application as submitted)."
      />
      {error && <ErrorState message={error} onRetry={reload} />}
      <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <div className="flex min-w-max gap-3">
          {COLUMNS.map((col) => {
            const items = data?.filter((j) => j.status === col) ?? [];
            const meta = STATUS_META[col];
            return (
              <section
                key={col}
                aria-label={meta.label}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(col);
                }}
                onDragLeave={() => setOver((o) => (o === col ? null : o))}
                onDrop={() => drop(col)}
                className={cn("flex w-[272px] shrink-0 flex-col rounded-xl border bg-surface-2/60 transition-colors", over === col ? "border-accent bg-accent-soft/40" : "border-border")}
              >
                <header className="flex items-center justify-between px-3 pt-3 pb-2">
                  <span className="flex items-center gap-2 text-[13px] font-semibold">
                    <Dot tone={meta.tone} />
                    {meta.label}
                  </span>
                  <span className="tabular rounded-md bg-surface px-1.5 text-[12px] text-muted">{data ? items.length : "–"}</span>
                </header>
                <p className="px-3 pb-2 text-[11.5px] leading-snug text-faint">{meta.description}</p>
                <div className="flex min-h-40 flex-1 flex-col gap-2 px-2 pb-2">
                  {!data && Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-lg" />)}
                  {items.map((j) => (
                    <article
                      key={j.id}
                      draggable
                      onDragStart={() => setDragId(j.id)}
                      onDragEnd={() => setDragId(null)}
                      className={cn("group cursor-grab rounded-lg border border-border bg-surface p-3 shadow-[var(--shadow-sm)] transition hover:border-border-strong active:cursor-grabbing", dragId === j.id && "opacity-50")}
                    >
                      <div className="flex items-start gap-2.5">
                        <ScoreChip ai={j.aiScore} heuristic={j.heuristic?.score} size="sm" />
                        <div className="min-w-0 flex-1">
                          <Link href={`/jobs/${j.id}`} className="line-clamp-2 text-[13px] leading-snug font-medium hover:text-accent">{j.title}</Link>
                          <div className="mt-0.5 truncate text-[12px] text-muted">{j.company}</div>
                        </div>
                        <GripVertical className="size-4 shrink-0 text-faint opacity-0 group-hover:opacity-100" aria-hidden />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11.5px] text-faint">
                        <span>{j.submittedAt ? `Sent ${formatDate(j.submittedAt)}` : `Found ${timeAgo(j.discoveredAt)}`}</span>
                        {j.followUpAt && (
                          <span className={cn("inline-flex items-center gap-1", new Date(j.followUpAt) < new Date() && "font-medium text-warning")}>
                            <CalendarClock className="size-3" />
                            {formatDate(j.followUpAt)}
                          </span>
                        )}
                      </div>
                    </article>
                  ))}
                  {data && !items.length && <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border text-[12px] text-faint">Drop here</div>}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[12px] text-muted">
        <Info className="size-3.5" /> New (unanalysed) and dismissed jobs live on the Jobs page.
      </p>
    </Page>
  );
}
