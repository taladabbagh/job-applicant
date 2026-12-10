"use client";

import { Building2, CheckCircle2, ExternalLink, KeyRound, Plus, Save, ScrollText, Trash2, XCircle } from "lucide-react";
import { useState } from "react";
import { DiscoveryButton } from "@/components/jobs";
import { Page, PageHeader } from "@/components/shell";
import { useToast } from "@/components/toast";
import { Badge, Button, Card, CardHeader, cn, ErrorState, Field, Input, Select, Skeleton, Switch, TagInput } from "@/components/ui";
import { api, useFetch } from "@/lib/client";
import { sourceLabel, timeAgo } from "@/lib/format";
import type { CompanyBoard, DiscoveryRun, DiscoverySettings } from "@/lib/types";

interface AdapterInfo { id: string; label: string; kind: string; homepage: string; description: string; coverage: string; terms: string | null; requiresEnv: string[]; available: boolean }
interface SourcesResponse { adapters: AdapterInfo[]; manual: { label: string; url: string; note: string }[] }

const ATS_HINT: Record<CompanyBoard["ats"], string> = {
  greenhouse: "boards.greenhouse.io/<slug>",
  lever: "jobs.lever.co/<slug>",
  ashby: "jobs.ashbyhq.com/<slug>",
  workable: "apply.workable.com/<slug>",
  smartrecruiters: "careers.smartrecruiters.com/<slug>",
};

export default function SourcesPage() {
  const toast = useToast();
  const { data: sources } = useFetch<SourcesResponse>("/api/sources");
  const { data: saved, error, reload } = useFetch<DiscoverySettings>("/api/discovery/settings");
  const { data: runs, reload: reloadRuns } = useFetch<{ current: DiscoveryRun | null; runs: DiscoveryRun[] }>("/api/discovery/run");
  const [s, setS] = useState<DiscoverySettings | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newBoard, setNewBoard] = useState<{ ats: CompanyBoard["ats"]; slug: string; name: string }>({ ats: "greenhouse", slug: "", name: "" });
  const [checking, setChecking] = useState(false);
  const [boardFilter, setBoardFilter] = useState("");

  if (saved && !s) setS(saved);
  const update = (fn: (x: DiscoverySettings) => DiscoverySettings) => {
    setS((x) => (x ? fn(x) : x));
    setDirty(true);
  };

  const save = async () => {
    if (!s) return;
    setSaving(true);
    try {
      const r = await api<DiscoverySettings>("/api/discovery/settings", { method: "PUT", body: s });
      setS(r);
      setDirty(false);
      toast.success("Discovery settings saved", "They apply from the next run.");
      reload();
    } catch (e) {
      toast.error("Could not save", (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const addBoard = async () => {
    if (!s) return;
    const slug = newBoard.slug.trim().replace(/^https?:\/\/[^/]+\//, "").split("/")[0];
    if (!slug) return;
    setChecking(true);
    try {
      const r = await api<{ engineeringJobs: number }>("/api/sources", { body: { ...newBoard, slug, name: newBoard.name || slug } });
      update((x) => ({ ...x, boards: [{ ats: newBoard.ats, slug, name: newBoard.name || slug, enabled: true }, ...x.boards.filter((b) => !(b.ats === newBoard.ats && b.slug === slug))] }));
      toast.success(`Board found: ${newBoard.name || slug}`, `${r.engineeringJobs} engineering roles open right now. Save to keep it.`);
      setNewBoard({ ...newBoard, slug: "", name: "" });
    } catch (e) {
      toast.error("Board not found", `${(e as Error).message}. Check the ATS and the slug in the company's careers URL.`);
    } finally {
      setChecking(false);
    }
  };

  if (error) return <Page><ErrorState message={error} onRetry={reload} /></Page>;

  return (
    <Page>
      <PageHeader
        title="Sources"
        description="Where the assistant looks, and what it keeps. Only official APIs and public feeds are used, at low volume, with each source credited and linked."
        actions={
          <>
            <Button variant={dirty ? "primary" : "secondary"} icon={<Save className="size-4" />} loading={saving} disabled={!dirty} onClick={save}>Save settings</Button>
            <DiscoveryButton variant="secondary" onDone={reloadRuns} />
          </>
        }
      />

      {!s ? (
        <div className="space-y-6"><Skeleton className="h-64 rounded-xl" /><Skeleton className="h-96 rounded-xl" /></div>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader title="What to look for" description="A listing is kept if its title matches a role keyword, contains no excluded word, and its location fits." />
            <div className="grid gap-5 px-5 pb-5 lg:grid-cols-2">
              <Field label="Role keywords (title must contain one)">{() => <TagInput label="Role keywords" value={s.roleKeywords} onChange={(v) => update((x) => ({ ...x, roleKeywords: v }))} />}</Field>
              <Field label="Exclude titles containing">{() => <TagInput label="Excluded keywords" value={s.excludeTitleKeywords} onChange={(v) => update((x) => ({ ...x, excludeTitleKeywords: v }))} />}</Field>
              <Field label="Regions" hint="Europe, United Arab Emirates, Middle East, Israel, Turkey, Worldwide, North America, Asia Pacific, Latin America, Africa">{() => <TagInput label="Regions" value={s.regions} onChange={(v) => update((x) => ({ ...x, regions: v }))} />}</Field>
              <div className="space-y-4">
                <Field label="Ignore listings older than (days, 0 = no limit)">{(id) => <Input id={id} type="number" min={0} max={365} value={s.maxAgeDays} onChange={(e) => update((x) => ({ ...x, maxAgeDays: Number(e.target.value) }))} className="w-32" />}</Field>
                <Switch label="Include remote jobs open to my regions" description="Remote roles restricted to other countries are still filtered out." checked={s.includeRemote} onChange={(v) => update((x) => ({ ...x, includeRemote: v }))} />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Job sources" description="Toggle which sources run. Keyed sources activate when their API key is in .env.local." />
            <ul className="divide-y divide-border border-t border-border">
              {sources?.adapters.map((a) => (
                <li key={a.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold">{a.label}</span>
                      <Badge tone="muted">{a.kind}</Badge>
                      {a.requiresEnv.length > 0 && (a.available ? <Badge tone="success" icon={<KeyRound className="size-3" />}>key configured</Badge> : <Badge tone="warning" icon={<KeyRound className="size-3" />}>needs {a.requiresEnv.join(" + ")}</Badge>)}
                      <a href={a.homepage} target="_blank" rel="noreferrer noopener" className="text-faint hover:text-accent" aria-label={`${a.label} website`}><ExternalLink className="size-3.5" /></a>
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-fg-2">{a.description}</p>
                    <p className="mt-1 text-[12px] text-muted">Coverage: {a.coverage}{a.terms ? ` · Terms: ${a.terms}` : ""}</p>
                  </div>
                  <div className="shrink-0">
                    <Switch hideLabel label={`Enable ${a.label}`} checked={s.sources[a.id] !== false} onChange={(v) => update((x) => ({ ...x, sources: { ...x.sources, [a.id]: v } }))} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader
              icon={<Building2 className="size-4" />}
              title={`Company career pages (${s.boards.filter((b) => b.enabled).length} active)`}
              description="Companies whose official job boards are checked directly. Find the ATS and slug in the company's careers URL."
            />
            <div className="space-y-4 px-5 pb-5">
              <div className="grid gap-2 rounded-lg border border-dashed border-border-strong p-3 sm:grid-cols-[160px_1fr_1fr_auto]">
                <Select aria-label="ATS" value={newBoard.ats} onChange={(e) => setNewBoard({ ...newBoard, ats: e.target.value as CompanyBoard["ats"] })}>
                  {Object.keys(ATS_HINT).map((a) => <option key={a} value={a}>{sourceLabel(a)}</option>)}
                </Select>
                <Input aria-label="Board slug" placeholder={`slug, e.g. ${ATS_HINT[newBoard.ats]}`} value={newBoard.slug} onChange={(e) => setNewBoard({ ...newBoard, slug: e.target.value })} />
                <Input aria-label="Company name" placeholder="Company name" value={newBoard.name} onChange={(e) => setNewBoard({ ...newBoard, name: e.target.value })} />
                <Button icon={<Plus className="size-4" />} loading={checking} onClick={addBoard} disabled={!newBoard.slug}>Check & add</Button>
              </div>
              <Input aria-label="Filter companies" placeholder="Filter companies…" value={boardFilter} onChange={(e) => setBoardFilter(e.target.value)} className="max-w-xs" />
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {s.boards.filter((b) => !boardFilter || b.name.toLowerCase().includes(boardFilter.toLowerCase())).map((b) => (
                  <li key={`${b.ats}:${b.slug}`} className={cn("flex items-center gap-3 rounded-lg border border-border px-3 py-2", !b.enabled && "opacity-55")}>
                    <input
                      type="checkbox"
                      aria-label={`Enable ${b.name}`}
                      className="size-4 accent-[var(--accent)]"
                      checked={b.enabled}
                      onChange={(e) => update((x) => ({ ...x, boards: x.boards.map((y) => (y === b ? { ...y, enabled: e.target.checked } : y)) }))}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium">{b.name}</div>
                      <div className="truncate text-[11.5px] text-muted">{sourceLabel(b.ats)} · {b.slug}</div>
                    </div>
                    <button aria-label={`Remove ${b.name}`} onClick={() => update((x) => ({ ...x, boards: x.boards.filter((y) => y !== b) }))} className="rounded p-1 text-faint hover:bg-surface-2 hover:text-danger">
                      <Trash2 className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Import-only sources" description="No public API, or automated access is prohibited. Use Import job with a URL or pasted text." />
              <ul className="space-y-3 px-5 pb-5">
                {sources?.manual.map((m) => (
                  <li key={m.label} className="text-[13px]">
                    <a href={m.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 font-medium hover:text-accent">{m.label}<ExternalLink className="size-3" /></a>
                    <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{m.note}</p>
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <CardHeader icon={<ScrollText className="size-4" />} title="Recent discovery runs" />
              <div className="space-y-4 px-5 pb-5">
                {!runs?.runs.length && <p className="text-[13px] text-muted">No runs yet.</p>}
                {runs?.runs.slice(0, 4).map((r) => (
                  <div key={r.id} className="rounded-lg border border-border">
                    <div className="flex items-center justify-between border-b border-border px-3 py-2 text-[12.5px]">
                      <span className="font-medium">{timeAgo(r.startedAt)}</span>
                      <span className="text-muted">{r.status === "running" ? "running…" : `${r.created} new · ${r.updated} refreshed`}</span>
                    </div>
                    <table className="w-full text-[12px]">
                      <thead className="text-left text-faint">
                        <tr><th className="px-3 py-1 font-medium">Source</th><th className="px-2 py-1 text-right font-medium">Fetched</th><th className="px-2 py-1 text-right font-medium">Kept</th><th className="px-2 py-1 text-right font-medium">New</th><th className="px-3 py-1 font-medium" /></tr>
                      </thead>
                      <tbody>
                        {r.results.map((x) => (
                          <tr key={x.source} className="border-t border-border">
                            <td className="px-3 py-1">{sourceLabel(x.source)}</td>
                            <td className="tabular px-2 py-1 text-right">{x.fetched}</td>
                            <td className="tabular px-2 py-1 text-right">{x.kept}</td>
                            <td className="tabular px-2 py-1 text-right">{x.created}</td>
                            <td className="px-3 py-1" title={x.error ?? "OK"}>{x.error ? <XCircle className={cn("size-3.5", x.error.startsWith("Not configured") ? "text-faint" : "text-danger")} /> : <CheckCircle2 className="size-3.5 text-success" />}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}
    </Page>
  );
}
