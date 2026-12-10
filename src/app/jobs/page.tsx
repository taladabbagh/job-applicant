"use client";

import { Archive, ArchiveRestore, CheckCircle2, Download, Filter, Loader2, Search, SearchX, Sparkles, Star, X, XCircle } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { DiscoveryButton, ImportJobDialog, JobRow } from "@/components/jobs";
import { Page, PageHeader } from "@/components/shell";
import { useToast } from "@/components/toast";
import { Badge, Button, Card, cn, EmptyState, ErrorState, Input, Select, Skeleton } from "@/components/ui";
import { api, useFetch } from "@/lib/client";
import { sourceLabel } from "@/lib/format";
import type { QueueItem } from "@/lib/queue";
import { STATUS_META, type JobStatus, type JobSummary } from "@/lib/types";

const STATUS_FILTERS: JobStatus[] = ["discovered", "analyzed", "approved", "preparing", "ready_for_review", "awaiting_submission", "submitted", "interview", "offer", "rejected", "dismissed"];
const SOURCES = ["greenhouse", "lever", "ashby", "workable", "smartrecruiters", "remotive", "arbeitnow", "himalayas", "jobicy", "remoteok", "hn-whoishiring", "adzuna", "jsearch", "linkedin", "wellfound", "manual"];

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-md border px-2 py-1 text-[12.5px] transition-colors",
        active ? "border-accent bg-accent-soft font-medium text-accent-ink" : "border-border text-fg-2 hover:border-border-strong hover:bg-surface-2",
      )}
    >
      {children}
    </button>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-[11.5px] font-semibold tracking-wide text-muted uppercase">{title}</legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </fieldset>
  );
}

function QueuePanel({ onChange }: { onChange: () => void }) {
  const [poll, setPoll] = useState(true);
  const { data, reload } = useFetch<{ queue: QueueItem[] }>("/api/queue", { poll: poll ? 2500 : undefined });
  const items = data?.queue ?? [];
  const active = items.some((i) => i.state === "queued" || i.state === "running");
  const doneCount = items.filter((i) => i.state === "done").length;

  useEffect(() => {
    const t = setTimeout(() => setPoll(active), 0);
    return () => clearTimeout(t);
  }, [active]);
  useEffect(() => {
    if (doneCount) onChange();
  }, [doneCount, onChange]);

  if (!items.length) return null;
  return (
    <Card className="mb-4 overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <div className="flex items-center gap-2 text-[13px] font-medium">
          <Sparkles className="size-4 text-accent" />
          AI analysis queue
          <span className="text-muted">· {items.filter((i) => i.state === "queued" || i.state === "running").length} remaining</span>
        </div>
        {!active && (
          <Button size="sm" variant="ghost" onClick={async () => { await api("/api/queue", { method: "DELETE" }); reload(); }}>
            Clear
          </Button>
        )}
      </div>
      <ul className="max-h-48 divide-y divide-border overflow-y-auto text-[12.5px]">
        {items.slice().reverse().map((i) => (
          <li key={`${i.jobId}-${i.state}`} className="flex items-center gap-2.5 px-4 py-2">
            {i.state === "running" ? <Loader2 className="size-3.5 animate-spin text-accent" /> : i.state === "done" ? <CheckCircle2 className="size-3.5 text-success" /> : i.state === "error" ? <XCircle className="size-3.5 text-danger" /> : <span className="size-3.5 rounded-full border border-border-strong" />}
            <a href={`/jobs/${i.jobId}`} className="truncate font-medium hover:text-accent">{i.title}</a>
            <span className="truncate text-muted">{i.company}</span>
            {i.error && <span className="ml-auto truncate text-danger" title={i.error}>{i.error}</span>}
            {i.state === "running" && <span className="ml-auto text-muted">researching & scoring…</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function JobsView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const toast = useToast();
  const [importOpen, setImportOpen] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [q, setQ] = useState(params.get("q") ?? "");

  const list = (k: string) => params.get(k)?.split(",").filter(Boolean) ?? [];
  const status = list("status");
  const source = list("source");
  const arrangement = list("arrangement");
  const minScore = params.get("minScore") ?? "";
  const sort = params.get("sort") ?? "best";
  const starred = params.get("starred") === "1";

  const setParam = useCallback(
    (k: string, v: string | string[] | null) => {
      const next = new URLSearchParams(params.toString());
      const val = Array.isArray(v) ? v.join(",") : v;
      if (val) next.set(k, val);
      else next.delete(k);
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [params, pathname, router],
  );
  const toggle = (k: string, current: string[], v: string) => setParam(k, current.includes(v) ? current.filter((x) => x !== v) : [...current, v]);

  // Debounced search box → URL
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== q) setParam("q", q || null);
    }, 250);
    return () => clearTimeout(t);
  }, [q, params, setParam]);

  const apiUrl = useMemo(() => {
    const p = new URLSearchParams(params.toString());
    if (status.includes("dismissed")) p.set("includeDismissed", "1");
    return `/api/jobs?${p.toString()}`;
  }, [params, status]);
  const { data, error, loading, reload } = useFetch<JobSummary[]>(apiUrl, { keepPrevious: true });
  const jobs = data ?? [];
  const activeFilterCount = status.length + source.length + arrangement.length + (minScore ? 1 : 0) + (starred ? 1 : 0);

  const bulk = async (action: "analyze" | "dismiss" | "restore" | "star") => {
    const ids = [...selected];
    try {
      const r = await api<{ changed?: number; queue?: QueueItem[] }>("/api/jobs/bulk", { body: { ids, action } });
      if (action === "analyze") toast.success(`Queued ${ids.length} job${ids.length > 1 ? "s" : ""} for AI analysis`, "Each takes about a minute: web research, then a calibrated assessment.");
      else toast.success(`Updated ${r.changed ?? 0} job${r.changed === 1 ? "" : "s"}`);
      setSelected(new Set());
      reload();
    } catch (e) {
      toast.error("Action failed", (e as Error).message);
    }
  };

  const star = async (j: JobSummary) => {
    await api(`/api/jobs/${j.id}`, { method: "PATCH", body: { starred: !j.starred } });
    reload();
  };

  const filters = (
    <div className="space-y-5">
      <FilterGroup title="Status">
        {STATUS_FILTERS.map((s) => (
          <Chip key={s} active={status.includes(s)} onClick={() => toggle("status", status, s)}>{STATUS_META[s].label}</Chip>
        ))}
      </FilterGroup>
      <FilterGroup title="Work arrangement">
        {["remote", "hybrid", "onsite", "unknown"].map((a) => (
          <Chip key={a} active={arrangement.includes(a)} onClick={() => toggle("arrangement", arrangement, a)}>{a === "onsite" ? "On-site" : a[0].toUpperCase() + a.slice(1)}</Chip>
        ))}
      </FilterGroup>
      <FilterGroup title="Minimum score">
        {["", "50", "65", "80"].map((m) => (
          <Chip key={m || "any"} active={minScore === m} onClick={() => setParam("minScore", m || null)}>{m ? `${m}+` : "Any"}</Chip>
        ))}
      </FilterGroup>
      <FilterGroup title="Source">
        {SOURCES.map((s) => (
          <Chip key={s} active={source.includes(s)} onClick={() => toggle("source", source, s)}>{sourceLabel(s)}</Chip>
        ))}
      </FilterGroup>
      <FilterGroup title="Other">
        <Chip active={starred} onClick={() => setParam("starred", starred ? null : "1")}>
          <span className="inline-flex items-center gap-1"><Star className="size-3" /> Starred</span>
        </Chip>
      </FilterGroup>
      {activeFilterCount > 0 && (
        <Button size="sm" variant="ghost" icon={<X className="size-3.5" />} onClick={() => router.replace(pathname)}>Clear all filters</Button>
      )}
    </div>
  );

  return (
    <Page>
      <PageHeader
        title="Jobs"
        description="Every opportunity discovered or imported, de-duplicated across sources. Select jobs to analyse them with AI or dismiss them in bulk."
        actions={
          <>
            <Button icon={<Download className="size-4" />} onClick={() => setImportOpen(true)}>Import job</Button>
            <DiscoveryButton onDone={reload} />
          </>
        }
      />
      <ImportJobDialog open={importOpen} onClose={() => setImportOpen(false)} />
      <QueuePanel onChange={reload} />

      <div className="grid gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <div className="sticky top-6">{filters}</div>
        </aside>

        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="relative min-w-52 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
              <Input aria-label="Search jobs" placeholder="Search title, company, location, tags…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
            </div>
            <Button className="lg:hidden" icon={<Filter className="size-4" />} onClick={() => setFiltersOpen((v) => !v)}>
              Filters{activeFilterCount ? ` (${activeFilterCount})` : ""}
            </Button>
            <Select aria-label="Sort" value={sort} onChange={(e) => setParam("sort", e.target.value === "best" ? null : e.target.value)} className="w-auto">
              <option value="best">Best match</option>
              <option value="ai">AI score first</option>
              <option value="newest">Newest</option>
              <option value="company">Company A–Z</option>
            </Select>
          </div>
          {filtersOpen && <Card className="mb-4 p-4 lg:hidden">{filters}</Card>}

          <Card className="overflow-hidden">
            <div className="flex min-h-12 items-center justify-between gap-3 border-b border-border px-4 py-2 sm:px-5">
              <label className="flex items-center gap-2.5 text-[13px] text-muted">
                <input
                  type="checkbox"
                  className="size-4 cursor-pointer accent-[var(--accent)]"
                  aria-label="Select all"
                  checked={jobs.length > 0 && selected.size === jobs.length}
                  onChange={(e) => setSelected(e.target.checked ? new Set(jobs.map((j) => j.id)) : new Set())}
                />
                {selected.size ? <span className="font-medium text-fg">{selected.size} selected</span> : <span><span className="tabular font-medium text-fg">{jobs.length}</span> jobs{loading && " · updating…"}</span>}
              </label>
              {selected.size > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button size="sm" variant="primary" icon={<Sparkles className="size-3.5" />} onClick={() => bulk("analyze")}>Analyze with AI</Button>
                  <Button size="sm" icon={<Star className="size-3.5" />} onClick={() => bulk("star")}>Star</Button>
                  {status.includes("dismissed") ? (
                    <Button size="sm" icon={<ArchiveRestore className="size-3.5" />} onClick={() => bulk("restore")}>Restore</Button>
                  ) : (
                    <Button size="sm" icon={<Archive className="size-3.5" />} onClick={() => bulk("dismiss")}>Dismiss</Button>
                  )}
                </div>
              )}
              {!selected.size && (
                <div className="hidden items-center gap-3 text-[11.5px] text-muted sm:flex">
                  <span className="inline-flex items-center gap-1.5"><Badge tone="accent">72</Badge> AI score</span>
                  <span className="inline-flex items-center gap-1.5"><span className="rounded border border-dashed border-border-strong px-1">~72</span> quick pre-score</span>
                </div>
              )}
            </div>

            {error ? (
              <div className="p-4"><ErrorState message={error} onRetry={reload} /></div>
            ) : !data ? (
              <div className="divide-y divide-border">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex gap-4 px-5 py-4">
                    <Skeleton className="h-10 w-11 rounded-lg" />
                    <div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/5" /><Skeleton className="h-3 w-3/5" /><Skeleton className="h-4 w-1/3" /></div>
                  </div>
                ))}
              </div>
            ) : jobs.length === 0 ? (
              activeFilterCount || q ? (
                <EmptyState icon={<SearchX className="size-5" />} title="No jobs match these filters" action={<Button onClick={() => { setQ(""); router.replace(pathname); }}>Clear filters</Button>}>
                  Try widening the score range or including more sources.
                </EmptyState>
              ) : (
                <EmptyState icon={<Search className="size-5" />} title="No jobs yet" action={<DiscoveryButton onDone={reload} />}>
                  Discovery searches company career pages and public job boards, then pre-scores each listing against your profile.
                </EmptyState>
              )
            ) : (
              <div className={cn("divide-y divide-border transition-opacity", loading && "opacity-60")}>
                {jobs.map((j) => (
                  <JobRow
                    key={j.id}
                    job={j}
                    selected={selected.has(j.id)}
                    onSelect={(v) => setSelected((s) => { const n = new Set(s); if (v) n.add(j.id); else n.delete(j.id); return n; })}
                    onStar={() => star(j)}
                  />
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </Page>
  );
}

export default function JobsPage() {
  return (
    <Suspense fallback={<Page><Skeleton className="h-96 rounded-xl" /></Page>}>
      <JobsView />
    </Suspense>
  );
}
