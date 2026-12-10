import { db, getSetting, nowIso, parseJson, setSetting } from "./db";
import { getProfile, upsertPosting } from "./repo";
import { adzuna, arbeitnow, hackerNews, himalayas, jobicy, jsearch, remoteok, remotive } from "./sources/aggregators";
import { companyBoardsAdapter } from "./sources/ats";
import { keep } from "./sources/filter";
import type { SourceAdapter } from "./sources/types";
import type { CompanyBoard, DiscoveryRun, DiscoverySettings, SourceRunResult } from "./types";

export const ADAPTERS: SourceAdapter[] = [companyBoardsAdapter, remotive, arbeitnow, himalayas, jobicy, remoteok, hackerNews, adzuna, jsearch];

/** Places that matter but have no public API we may use. Import listings by URL or pasted text. */
export const MANUAL_SOURCES = [
  { label: "LinkedIn Jobs", url: "https://www.linkedin.com/jobs/", note: "No public API and scraping violates LinkedIn's terms. Paste a job URL or text into Import, or enable JSearch which licenses Google for Jobs data." },
  { label: "Wellfound (AngelList)", url: "https://wellfound.com/jobs", note: "No public API; automated access is prohibited. Import individual listings." },
  { label: "Indeed", url: "https://www.indeed.com", note: "Publisher API closed to new users. Covered indirectly through JSearch/Adzuna." },
  { label: "Glassdoor", url: "https://www.glassdoor.com/Job/", note: "No public jobs API. Covered indirectly through JSearch." },
  { label: "Bayt (Gulf)", url: "https://www.bayt.com", note: "Largest UAE/GCC board. No API: import listings manually or via JSearch." },
  { label: "GulfTalent", url: "https://www.gulftalent.com", note: "UAE/GCC focused. Import listings manually." },
  { label: "Relocate.me", url: "https://relocate.me", note: "Tech jobs with relocation packages (Europe). Import listings manually." },
  { label: "EU-Startups Jobs", url: "https://www.eu-startups.com/jobs/", note: "European startup roles. Import listings manually." },
  { label: "Otta / Welcome to the Jungle", url: "https://app.welcometothejungle.com", note: "Curated EU tech companies. Import listings manually." },
  { label: "Secret Tel Aviv / AllJobs", url: "https://jobs.secrettelaviv.com", note: "English-speaking roles in Israel. Import listings manually." },
];

const b = (ats: CompanyBoard["ats"], slug: string, name: string): CompanyBoard => ({ ats, slug, name, enabled: true });

export const DEFAULT_BOARDS: CompanyBoard[] = [
  // Europe-based or large EU engineering hubs
  b("greenhouse", "gitlab", "GitLab"), b("greenhouse", "cloudflare", "Cloudflare"), b("greenhouse", "datadog", "Datadog"),
  b("greenhouse", "stripe", "Stripe"), b("greenhouse", "elastic", "Elastic"), b("greenhouse", "mongodb", "MongoDB"),
  b("greenhouse", "n26", "N26"), b("greenhouse", "contentful", "Contentful"), b("greenhouse", "hellofresh", "HelloFresh"),
  b("greenhouse", "celonis", "Celonis"), b("greenhouse", "monzo", "Monzo"), b("greenhouse", "wise", "Wise"),
  b("greenhouse", "adyen", "Adyen"), b("greenhouse", "sumup", "SumUp"), b("greenhouse", "trivago", "trivago"),
  b("greenhouse", "wolt", "Wolt"), b("greenhouse", "tines", "Tines"), b("greenhouse", "intercom", "Intercom"),
  b("greenhouse", "typeform", "Typeform"), b("greenhouse", "grafanalabs", "Grafana Labs"),
  b("ashby", "pleo", "Pleo"), b("ashby", "n8n", "n8n"), b("ashby", "elevenlabs", "ElevenLabs"),
  b("ashby", "lovable", "Lovable"), b("ashby", "synthesia", "Synthesia"),
  b("lever", "swile", "Swile"), b("lever", "blablacar", "BlaBlaCar"),
  // UAE / Middle East
  b("greenhouse", "careem", "Careem"), b("greenhouse", "payoneer", "Payoneer"),
  // Israel
  b("greenhouse", "riskified", "Riskified"), b("greenhouse", "similarweb", "Similarweb"),
  // Remote-first / global
  b("greenhouse", "figma", "Figma"), b("greenhouse", "vercel", "Vercel"), b("ashby", "linear", "Linear"),
  b("ashby", "supabase", "Supabase"), b("ashby", "posthog", "PostHog"), b("ashby", "notion", "Notion"),
  b("ashby", "ramp", "Ramp"), b("ashby", "cohere", "Cohere"), b("ashby", "resend", "Resend"),
  b("lever", "palantir", "Palantir"), b("lever", "binance", "Binance"),
];

export const DEFAULT_SETTINGS: DiscoverySettings = {
  roleKeywords: [
    "Software Engineer", "Software Developer", "Full Stack", "Fullstack", "Backend", "Back End", "Frontend",
    "Front End", "DevOps", "Platform Engineer", "AI Engineer", "ML Engineer", "Web Developer", "Product Engineer",
    "Node", "React", "TypeScript",
  ],
  excludeTitleKeywords: ["Staff", "Principal", "Director", "Head", "Manager", "VP", "Intern", "Werkstudent", "Android", "iOS", "Embedded", "Firmware", "Salesforce", "SAP"],
  regions: ["Europe", "United Arab Emirates", "Israel", "Worldwide"],
  includeRemote: true,
  maxAgeDays: 45,
  sources: Object.fromEntries(ADAPTERS.map((a) => [a.id, a.enabledByDefault])),
  boards: DEFAULT_BOARDS,
};

export function getDiscoverySettings(): DiscoverySettings {
  const saved = getSetting<Partial<DiscoverySettings>>("discovery", {});
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    sources: { ...DEFAULT_SETTINGS.sources, ...(saved.sources ?? {}) },
    boards: saved.boards ?? DEFAULT_SETTINGS.boards,
  };
}

export function saveDiscoverySettings(s: DiscoverySettings) {
  setSetting("discovery", s);
}

export function adapterAvailable(a: SourceAdapter): boolean {
  return (a.requiresEnv ?? []).every((k) => !!process.env[k]);
}

function rowToRun(r: Record<string, unknown>): DiscoveryRun {
  return {
    id: r.id as number,
    startedAt: r.started_at as string,
    finishedAt: (r.finished_at as string) ?? null,
    status: r.status as DiscoveryRun["status"],
    results: parseJson<SourceRunResult[]>(r.results, []),
    created: r.created as number,
    updated: r.updated as number,
  };
}

export function listRuns(limit = 10): DiscoveryRun[] {
  return (db().prepare("SELECT * FROM discovery_runs ORDER BY id DESC LIMIT ?").all(limit) as Record<string, unknown>[]).map(rowToRun);
}

export function currentRun(): DiscoveryRun | null {
  const r = db().prepare("SELECT * FROM discovery_runs WHERE status = 'running' ORDER BY id DESC LIMIT 1").get() as Record<string, unknown> | undefined;
  if (!r) return null;
  const run = rowToRun(r);
  // A run "running" for > 15 min was interrupted (server restart).
  if (Date.now() - new Date(run.startedAt).getTime() > 15 * 60_000) {
    db().prepare("UPDATE discovery_runs SET status = 'failed', finished_at = ? WHERE id = ?").run(nowIso(), run.id);
    return null;
  }
  return run;
}

/** Starts a discovery run in the background and returns its id immediately. */
export function startDiscovery(onlySources?: string[]): number {
  const running = currentRun();
  if (running) return running.id;
  const res = db().prepare("INSERT INTO discovery_runs(started_at, status) VALUES(?, 'running')").run(nowIso());
  const runId = Number(res.lastInsertRowid);
  void runDiscovery(runId, onlySources).catch((e) => {
    db().prepare("UPDATE discovery_runs SET status = 'failed', finished_at = ? WHERE id = ?").run(nowIso(), runId);
    console.error("[discovery] failed", e);
  });
  return runId;
}

export async function runDiscovery(runId: number, onlySources?: string[]) {
  const settings = getDiscoverySettings();
  const profile = getProfile();
  const results: SourceRunResult[] = [];
  let created = 0;
  let updated = 0;
  const save = (status: string) =>
    db()
      .prepare("UPDATE discovery_runs SET results = ?, created = ?, updated = ?, status = ?, finished_at = ? WHERE id = ?")
      .run(JSON.stringify(results), created, updated, status, status === "running" ? null : nowIso(), runId);

  const adapters = ADAPTERS.filter((a) => (onlySources ? onlySources.includes(a.id) : settings.sources[a.id] !== false));
  // Sources hit different hosts, so they run concurrently; each one throttles itself per host.
  await Promise.all(
    adapters.map(async (a) => {
      const t0 = Date.now();
      const r: SourceRunResult = { source: a.id, fetched: 0, kept: 0, created: 0, updated: 0, error: null, ms: 0 };
      results.push(r);
      if (!adapterAvailable(a)) {
        r.error = `Not configured (needs ${a.requiresEnv?.join(", ")})`;
        save("running");
        return;
      }
      const logs: string[] = [];
      try {
        const postings = await a.fetch({ settings, profile, log: (m) => logs.push(m) });
        r.fetched = postings.length;
        const kept = postings.filter((p) => p.title && p.company && p.url && keep(p, settings));
        r.kept = kept.length;
        const tx = db().transaction(() => {
          for (const p of kept) {
            const outcome = upsertPosting(p, profile);
            if (outcome === "created") r.created++;
            else r.updated++;
          }
        });
        tx();
        const boardErr = logs.find((l) => l.startsWith("Board errors"));
        if (boardErr) r.error = boardErr;
      } catch (e) {
        r.error = (e as Error).message;
      }
      r.ms = Date.now() - t0;
      created += r.created;
      updated += r.updated;
      save("running");
    }),
  );
  save("done");
}
