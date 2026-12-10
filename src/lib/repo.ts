import fs from "node:fs";
import path from "node:path";
import { db, DATA_DIR, nowIso, parseJson } from "./db";
import { EMPTY_PROFILE, ProfileSchema, type Profile } from "./profile-schema";
import { detectRisks } from "./risk";
import { heuristicScore, HEURISTIC_VERSION } from "./scoring";
import { fingerprint, normalize, normalizeCompany } from "./text";
import type {
  AiAnalysis,
  AiResearch,
  HeuristicScore,
  Job,
  JobEvent,
  JobStatus,
  JobSummary,
  Materials,
  RiskFlag,
  SourceLink,
  WorkArrangement,
} from "./types";
import { JOB_STATUSES, STATUS_META } from "./types";

// ── Profile ────────────────────────────────────────────────────────────────

export function getProfile(): Profile {
  const row = db().prepare("SELECT data FROM profile WHERE id = 1").get() as { data: string } | undefined;
  if (row) {
    const parsed = ProfileSchema.safeParse(parseJson(row.data, {}));
    if (parsed.success) return parsed.data;
  }
  // First run: seed from the private local file if present (never committed).
  const seedPath = path.join(DATA_DIR, "profile.seed.json");
  let seed: Profile = EMPTY_PROFILE;
  if (fs.existsSync(seedPath)) {
    const parsed = ProfileSchema.safeParse(parseJson(fs.readFileSync(seedPath, "utf8"), {}));
    if (parsed.success) seed = parsed.data;
  }
  saveProfile(seed, { rescore: false });
  return seed;
}

export function profileUpdatedAt(): string | null {
  const row = db().prepare("SELECT updated_at FROM profile WHERE id = 1").get() as { updated_at: string } | undefined;
  return row?.updated_at ?? null;
}

export function saveProfile(p: Profile, opts: { rescore?: boolean } = {}): Profile {
  const valid = ProfileSchema.parse(p);
  db()
    .prepare(
      `INSERT INTO profile(id, data, updated_at) VALUES(1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    )
    .run(JSON.stringify(valid), nowIso());
  if (opts.rescore !== false) rescoreAll(valid);
  return valid;
}

// ── Jobs ───────────────────────────────────────────────────────────────────

type Row = Record<string, unknown>;

function rowToJob(r: Row): Job {
  return {
    id: r.id as number,
    fingerprint: r.fingerprint as string,
    source: r.source as string,
    sourceJobId: (r.source_job_id as string) ?? null,
    url: r.url as string,
    applyUrl: (r.apply_url as string) ?? null,
    company: r.company as string,
    title: r.title as string,
    location: r.location as string,
    arrangement: r.arrangement as WorkArrangement,
    countries: parseJson<string[]>(r.countries, []),
    employmentType: (r.employment_type as string) ?? null,
    salaryMin: (r.salary_min as number) ?? null,
    salaryMax: (r.salary_max as number) ?? null,
    salaryCurrency: (r.salary_currency as string) ?? null,
    salaryPeriod: (r.salary_period as string) ?? null,
    salaryText: (r.salary_text as string) ?? null,
    description: (r.description as string) ?? "",
    tags: parseJson<string[]>(r.tags, []),
    postedAt: (r.posted_at as string) ?? null,
    expiresAt: (r.expires_at as string) ?? null,
    discoveredAt: r.discovered_at as string,
    lastSeenAt: r.last_seen_at as string,
    status: r.status as JobStatus,
    starred: !!r.starred,
    notes: (r.notes as string) ?? "",
    followUpAt: (r.follow_up_at as string) ?? null,
    submittedAt: (r.submitted_at as string) ?? null,
    heuristic: parseJson<HeuristicScore | null>(r.heuristic, null),
    analysis: parseJson<AiAnalysis | null>(r.analysis, null),
    analyzedAt: (r.analyzed_at as string) ?? null,
    research: parseJson<AiResearch | null>(r.research, null),
    riskFlags: parseJson<RiskFlag[]>(r.risk_flags, []),
    links: parseJson<SourceLink[]>(r.links, []),
    meta: parseJson<Record<string, unknown>>(r.meta, {}),
    duplicateOf: (r.duplicate_of as number) ?? null,
  };
}

const SUMMARY_COLUMNS = `id, fingerprint, source, source_job_id, url, apply_url, company, title, location, arrangement,
  countries, employment_type, salary_min, salary_max, salary_currency, salary_period, salary_text, tags, posted_at,
  expires_at, discovered_at, last_seen_at, status, starred, notes, follow_up_at, submitted_at, heuristic, ai_score,
  analyzed_at, risk_flags, links, meta, duplicate_of,
  json_extract(analysis, '$.recommendation.decision') AS ai_decision,
  EXISTS(SELECT 1 FROM materials m WHERE m.job_id = jobs.id) AS has_materials`;

function rowToSummary(r: Row): JobSummary {
  const { description: _d, analysis: _a, research: _r, ...rest } = rowToJob({ ...r, description: "", analysis: null, research: null });
  void _d; void _a; void _r;
  return {
    ...rest,
    aiScore: (r.ai_score as number) ?? null,
    aiDecision: (r.ai_decision as JobSummary["aiDecision"]) ?? null,
    hasMaterials: !!r.has_materials,
  };
}

export interface JobFilters {
  q?: string;
  status?: string[];
  source?: string[];
  arrangement?: string[];
  minScore?: number;
  starred?: boolean;
  includeDismissed?: boolean;
  sort?: "best" | "newest" | "company" | "ai";
  limit?: number;
}

export function listJobs(f: JobFilters = {}): JobSummary[] {
  const where: string[] = ["duplicate_of IS NULL"];
  const args: unknown[] = [];
  if (f.q) {
    where.push("(title LIKE ? OR company LIKE ? OR location LIKE ? OR tags LIKE ?)");
    const like = `%${f.q}%`;
    args.push(like, like, like, like);
  }
  if (f.status?.length) {
    where.push(`status IN (${f.status.map(() => "?").join(",")})`);
    args.push(...f.status);
  } else if (!f.includeDismissed) where.push("status != 'dismissed'");
  if (f.source?.length) {
    where.push(`source IN (${f.source.map(() => "?").join(",")})`);
    args.push(...f.source);
  }
  if (f.arrangement?.length) {
    where.push(`arrangement IN (${f.arrangement.map(() => "?").join(",")})`);
    args.push(...f.arrangement);
  }
  if (f.minScore) {
    where.push("COALESCE(ai_score, heuristic_score, 0) >= ?");
    args.push(f.minScore);
  }
  if (f.starred) where.push("starred = 1");
  const order =
    f.sort === "newest"
      ? "COALESCE(posted_at, discovered_at) DESC"
      : f.sort === "company"
        ? "company COLLATE NOCASE ASC, title ASC"
        : f.sort === "ai"
          ? "ai_score IS NULL, ai_score DESC, heuristic_score DESC"
          : "starred DESC, COALESCE(ai_score, heuristic_score, 0) DESC, COALESCE(posted_at, discovered_at) DESC";
  const sql = `SELECT ${SUMMARY_COLUMNS} FROM jobs WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT ?`;
  args.push(f.limit ?? 1000);
  return (db().prepare(sql).all(...args) as Row[]).map(rowToSummary);
}

export function getJob(id: number): Job | null {
  const r = db().prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Row | undefined;
  return r ? rowToJob(r) : null;
}

export interface NormalizedPosting {
  source: string;
  sourceJobId: string | null;
  url: string;
  applyUrl: string | null;
  company: string;
  title: string;
  location: string;
  arrangement: WorkArrangement;
  countries: string[];
  employmentType: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  salaryText: string | null;
  description: string;
  tags: string[];
  postedAt: string | null;
  expiresAt: string | null;
  links: SourceLink[];
  meta: Record<string, unknown>;
}

export function upsertPosting(p: NormalizedPosting, profile: Profile): "created" | "updated" {
  const conn = db();
  const now = nowIso();
  const fp = fingerprint(p.company, p.title, p.location);
  const existing = (
    (p.sourceJobId
      ? conn.prepare("SELECT * FROM jobs WHERE source = ? AND source_job_id = ?").get(p.source, p.sourceJobId)
      : undefined) ?? conn.prepare("SELECT * FROM jobs WHERE fingerprint = ?").get(fp)
  ) as Row | undefined;

  if (existing) {
    const job = rowToJob(existing);
    // Merge links from other sources so you can see every place it was listed.
    const links = [...job.links];
    for (const l of p.links) if (!links.some((x) => x.url === l.url)) links.push(l);
    const description = job.description.length >= p.description.length ? job.description : p.description;
    conn
      .prepare(
        `UPDATE jobs SET last_seen_at = ?, links = ?, description = ?, apply_url = COALESCE(apply_url, ?),
         salary_min = COALESCE(salary_min, ?), salary_max = COALESCE(salary_max, ?),
         salary_currency = COALESCE(salary_currency, ?), salary_text = COALESCE(salary_text, ?),
         expires_at = COALESCE(?, expires_at) WHERE id = ?`,
      )
      .run(now, JSON.stringify(links), description, p.applyUrl, p.salaryMin, p.salaryMax, p.salaryCurrency, p.salaryText, p.expiresAt, job.id);
    refreshDerived(job.id, profile);
    return "updated";
  }

  const res = conn
    .prepare(
      `INSERT INTO jobs(fingerprint, source, source_job_id, url, apply_url, company, title, location, arrangement, countries,
        employment_type, salary_min, salary_max, salary_currency, salary_period, salary_text, description, tags, posted_at,
        expires_at, discovered_at, last_seen_at, links, meta)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      fp, p.source, p.sourceJobId, p.url, p.applyUrl, p.company, p.title, p.location, p.arrangement,
      JSON.stringify(p.countries), p.employmentType, p.salaryMin, p.salaryMax, p.salaryCurrency, p.salaryPeriod,
      p.salaryText, p.description, JSON.stringify(p.tags), p.postedAt, p.expiresAt, now, now,
      JSON.stringify(p.links), JSON.stringify(p.meta),
    );
  const id = Number(res.lastInsertRowid);
  addEvent(id, "discovered", `Discovered via ${p.source}.`);
  refreshDerived(id, profile);
  return "created";
}

/** Recomputes heuristic score + risk flags for a job. */
export function refreshDerived(id: number, profile: Profile) {
  const job = getJob(id);
  if (!job) return;
  const h = heuristicScore(profile, job);
  const risks = detectRisks(job);
  db()
    .prepare("UPDATE jobs SET heuristic = ?, heuristic_score = ?, risk_flags = ? WHERE id = ?")
    .run(JSON.stringify(h), h.score, JSON.stringify(risks), id);
}

export function rescoreAll(profile: Profile) {
  const ids = db().prepare("SELECT id FROM jobs").all() as { id: number }[];
  const tx = db().transaction(() => ids.forEach(({ id }) => refreshDerived(id, profile)));
  tx();
}

export function rescoreStale(profile: Profile) {
  const ids = db()
    .prepare("SELECT id FROM jobs WHERE heuristic IS NULL OR json_extract(heuristic, '$.version') != ?")
    .all(HEURISTIC_VERSION) as { id: number }[];
  if (!ids.length) return;
  const tx = db().transaction(() => ids.forEach(({ id }) => refreshDerived(id, profile)));
  tx();
}

export function saveAnalysis(id: number, analysis: AiAnalysis, research: AiResearch | null) {
  const job = getJob(id);
  const score = Math.max(0, Math.min(100, Math.round(analysis.match.overallScore)));
  analysis.match.overallScore = score;
  db()
    .prepare("UPDATE jobs SET analysis = ?, ai_score = ?, analyzed_at = ?, research = ? WHERE id = ?")
    .run(JSON.stringify(analysis), score, nowIso(), research ? JSON.stringify(research) : null, id);
  if (job?.status === "discovered") setStatus(id, "analyzed", "AI analysis completed.");
  else addEvent(id, "analysis", `AI analysis refreshed (score ${score}).`);
}

// Allowed transitions keep the pipeline honest. "submitted" can only be set by you.
const NEXT: Record<JobStatus, JobStatus[]> = {
  discovered: ["analyzed", "approved", "dismissed"],
  analyzed: ["approved", "dismissed", "discovered"],
  approved: ["preparing", "ready_for_review", "dismissed", "analyzed"],
  preparing: ["ready_for_review", "approved", "dismissed"],
  ready_for_review: ["awaiting_submission", "preparing", "approved", "dismissed"],
  awaiting_submission: ["submitted", "ready_for_review", "dismissed"],
  submitted: ["interview", "rejected", "offer"],
  interview: ["offer", "rejected"],
  offer: ["rejected", "interview"],
  rejected: ["interview", "submitted"],
  dismissed: ["discovered", "analyzed", "approved"],
};

export function allowedTransitions(s: JobStatus): JobStatus[] {
  return NEXT[s];
}

export function setStatus(id: number, status: JobStatus, message?: string, opts: { force?: boolean } = {}) {
  if (!JOB_STATUSES.includes(status)) throw new Error(`Unknown status ${status}`);
  const job = getJob(id);
  if (!job) throw new Error("Job not found");
  if (job.status === status) return job;
  if (!opts.force && !NEXT[job.status].includes(status))
    throw new Error(`Cannot move from "${STATUS_META[job.status].label}" to "${STATUS_META[status].label}".`);
  const sets = ["status = ?"];
  const args: unknown[] = [status];
  if (status === "submitted" && !job.submittedAt) {
    sets.push("submitted_at = ?");
    args.push(nowIso());
    if (!job.followUpAt) {
      sets.push("follow_up_at = ?");
      args.push(new Date(Date.now() + 7 * 86_400_000).toISOString());
    }
  }
  args.push(id);
  db().prepare(`UPDATE jobs SET ${sets.join(", ")} WHERE id = ?`).run(...args);
  addEvent(id, "status", message ?? `Moved to ${STATUS_META[status].label}.`);
  return getJob(id);
}

export function updateJobFields(
  id: number,
  fields: Partial<Pick<Job, "notes" | "starred" | "followUpAt" | "applyUrl">>,
) {
  const map: Record<string, string> = { notes: "notes", starred: "starred", followUpAt: "follow_up_at", applyUrl: "apply_url" };
  const sets: string[] = [];
  const args: unknown[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (!(k in map) || v === undefined) continue;
    sets.push(`${map[k]} = ?`);
    args.push(typeof v === "boolean" ? (v ? 1 : 0) : v);
  }
  if (!sets.length) return;
  args.push(id);
  db().prepare(`UPDATE jobs SET ${sets.join(", ")} WHERE id = ?`).run(...args);
  if ("followUpAt" in fields) addEvent(id, "follow_up", fields.followUpAt ? `Follow-up set for ${fields.followUpAt.slice(0, 10)}.` : "Follow-up cleared.");
}

export function deleteJob(id: number) {
  db().prepare("DELETE FROM jobs WHERE id = ?").run(id);
}

/**
 * Same company + similar title already in your active pipeline or submitted.
 * Used to stop accidental duplicate applications.
 */
export function findApplicationConflicts(id: number): { id: number; title: string; company: string; status: JobStatus }[] {
  const job = getJob(id);
  if (!job) return [];
  const company = normalizeCompany(job.company);
  const words = new Set(normalize(job.title).split(" ").filter((w) => w.length > 2));
  const rows = db()
    .prepare(
      `SELECT id, title, company, status FROM jobs WHERE id != ? AND status IN
       ('approved','preparing','ready_for_review','awaiting_submission','submitted','interview','offer')`,
    )
    .all(id) as { id: number; title: string; company: string; status: JobStatus }[];
  return rows.filter((r) => {
    if (normalizeCompany(r.company) !== company) return false;
    const other = normalize(r.title).split(" ").filter((w) => w.length > 2);
    const overlap = other.filter((w) => words.has(w)).length;
    return overlap / Math.max(1, Math.max(words.size, other.length)) >= 0.6;
  });
}

// ── Events ─────────────────────────────────────────────────────────────────

export function addEvent(jobId: number, type: string, message: string) {
  db().prepare("INSERT INTO job_events(job_id, at, type, message) VALUES(?,?,?,?)").run(jobId, nowIso(), type, message);
}

export function listEvents(jobId: number): JobEvent[] {
  return (
    db().prepare("SELECT id, job_id, at, type, message FROM job_events WHERE job_id = ? ORDER BY at DESC, id DESC").all(jobId) as Row[]
  ).map((r) => ({ id: r.id as number, jobId: r.job_id as number, at: r.at as string, type: r.type as string, message: r.message as string }));
}

export function recentEvents(limit = 15): (JobEvent & { title: string; company: string })[] {
  return (
    db()
      .prepare(
        `SELECT e.id, e.job_id, e.at, e.type, e.message, j.title, j.company FROM job_events e
         JOIN jobs j ON j.id = e.job_id WHERE e.type != 'discovered' ORDER BY e.at DESC, e.id DESC LIMIT ?`,
      )
      .all(limit) as Row[]
  ).map((r) => ({
    id: r.id as number, jobId: r.job_id as number, at: r.at as string, type: r.type as string,
    message: r.message as string, title: r.title as string, company: r.company as string,
  }));
}

// ── Materials ──────────────────────────────────────────────────────────────

export function getMaterials(jobId: number): Materials | null {
  const r = db()
    .prepare("SELECT data, version, approved FROM materials WHERE job_id = ? ORDER BY version DESC LIMIT 1")
    .get(jobId) as { data: string; version: number; approved: number } | undefined;
  if (!r) return null;
  return { ...parseJson<Materials>(r.data, {} as Materials), version: r.version, approved: !!r.approved };
}

export function listMaterialVersions(jobId: number): { version: number; createdAt: string; generatedBy: string; approved: boolean }[] {
  return (
    db().prepare("SELECT version, created_at, data, approved FROM materials WHERE job_id = ? ORDER BY version DESC").all(jobId) as Row[]
  ).map((r) => ({
    version: r.version as number,
    createdAt: r.created_at as string,
    generatedBy: parseJson<Materials>(r.data, {} as Materials).generatedBy ?? "ai",
    approved: !!r.approved,
  }));
}

/** Saves a new version (AI generation) or overwrites the latest one (manual edits). */
export function saveMaterials(jobId: number, m: Omit<Materials, "version">, opts: { newVersion: boolean }): Materials {
  const conn = db();
  const latest = conn.prepare("SELECT id, version FROM materials WHERE job_id = ? ORDER BY version DESC LIMIT 1").get(jobId) as
    | { id: number; version: number }
    | undefined;
  const now = nowIso();
  if (!latest || opts.newVersion) {
    const version = (latest?.version ?? 0) + 1;
    const data: Materials = { ...m, version, createdAt: now, updatedAt: now };
    conn
      .prepare("INSERT INTO materials(job_id, version, data, created_at, updated_at, approved) VALUES(?,?,?,?,?,?)")
      .run(jobId, version, JSON.stringify(data), now, now, m.approved ? 1 : 0);
    return data;
  }
  const data: Materials = { ...m, version: latest.version, updatedAt: now };
  conn
    .prepare("UPDATE materials SET data = ?, updated_at = ?, approved = ? WHERE id = ?")
    .run(JSON.stringify(data), now, m.approved ? 1 : 0, latest.id);
  return data;
}

// ── Dashboard stats ────────────────────────────────────────────────────────

export function stats() {
  const conn = db();
  const byStatus = Object.fromEntries(
    (conn.prepare("SELECT status, COUNT(*) n FROM jobs WHERE duplicate_of IS NULL GROUP BY status").all() as { status: string; n: number }[]).map(
      (r) => [r.status, r.n],
    ),
  ) as Record<string, number>;
  const bySource = conn
    .prepare("SELECT source, COUNT(*) n FROM jobs GROUP BY source ORDER BY n DESC")
    .all() as { source: string; n: number }[];
  const histogram = conn
    .prepare(
      `SELECT CAST(MIN(COALESCE(ai_score, heuristic_score, 0), 99) / 10 AS INTEGER) AS bucket, COUNT(*) n,
       SUM(CASE WHEN ai_score IS NOT NULL THEN 1 ELSE 0 END) ai
       FROM jobs WHERE status != 'dismissed' GROUP BY bucket ORDER BY bucket`,
    )
    .all() as { bucket: number; n: number; ai: number }[];
  const byCategory = conn
    .prepare(
      `SELECT COALESCE(json_extract(heuristic, '$.roleCategory'), 'Other') AS category, COUNT(*) n
       FROM jobs WHERE status != 'dismissed' GROUP BY category ORDER BY n DESC`,
    )
    .all() as { category: string; n: number }[];
  const weekly = conn
    .prepare(
      `SELECT strftime('%Y-%W', discovered_at) wk, MIN(substr(discovered_at, 1, 10)) day, COUNT(*) n
       FROM jobs GROUP BY wk ORDER BY wk DESC LIMIT 8`,
    )
    .all() as { wk: string; day: string; n: number }[];
  const followUps = conn
    .prepare(
      `SELECT id, title, company, follow_up_at, status FROM jobs WHERE follow_up_at IS NOT NULL
       AND status IN ('submitted','interview','awaiting_submission') ORDER BY follow_up_at ASC LIMIT 8`,
    )
    .all() as { id: number; title: string; company: string; follow_up_at: string; status: string }[];
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
  const aiUsage = conn
    .prepare("SELECT COUNT(*) calls, COALESCE(SUM(input_tokens),0) input, COALESCE(SUM(output_tokens),0) output FROM ai_usage")
    .get() as { calls: number; input: number; output: number };
  return { byStatus, bySource, histogram, byCategory, weekly: weekly.reverse(), followUps, total, aiUsage };
}
