import type { NormalizedPosting } from "../repo";
import { detectArrangement, detectRegions, htmlToText, safeUrl, toIso } from "../text";
import { getJson } from "./http";
import type { SourceAdapter } from "./types";

// Public aggregator APIs. Each asks consumers to credit and link back to the
// original listing; the UI always shows the source and links to it.

function posting(source: string, sourceLabel: string, p: Omit<NormalizedPosting, "source" | "links" | "meta" | "countries" | "arrangement"> & Partial<Pick<NormalizedPosting, "countries" | "arrangement" | "meta">>): NormalizedPosting {
  return {
    ...p,
    source,
    arrangement: p.arrangement ?? detectArrangement(p.location, p.title),
    countries: p.countries ?? detectRegions(p.location),
    links: [
      { label: `${sourceLabel} listing`, url: p.url, kind: "listing" },
      ...(p.applyUrl && p.applyUrl !== p.url ? [{ label: "Apply page", url: p.applyUrl, kind: "apply" as const }] : []),
    ],
    meta: p.meta ?? {},
  };
}

const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : typeof v === "string" && v ? [v] : []);

export const remotive: SourceAdapter = {
  id: "remotive",
  label: "Remotive",
  kind: "aggregator",
  homepage: "https://remotive.com",
  description: "Curated remote jobs. Software development + DevOps categories.",
  coverage: "Remote, often worldwide or EMEA",
  terms: "Credit Remotive and link back to the Remotive listing.",
  enabledByDefault: true,
  async fetch() {
    const out: NormalizedPosting[] = [];
    for (const category of ["software-dev", "devops"]) {
      const data = await getJson<{ jobs: Record<string, unknown>[] }>(`https://remotive.com/api/remote-jobs?category=${category}`);
      for (const j of data.jobs ?? []) {
        const location = String(j.candidate_required_location ?? "");
        out.push(
          posting("remotive", "Remotive", {
            sourceJobId: String(j.id),
            url: String(j.url),
            applyUrl: String(j.url),
            company: String(j.company_name ?? ""),
            title: String(j.title ?? ""),
            location: location ? `Remote (${location})` : "Remote",
            arrangement: "remote",
            countries: detectRegions(location),
            employmentType: (j.job_type as string) ?? null,
            salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null,
            salaryText: (j.salary as string) || null,
            description: htmlToText(j.description as string),
            tags: arr(j.tags),
            postedAt: toIso(j.publication_date),
            expiresAt: null,
          }),
        );
      }
    }
    return out;
  },
};

export const arbeitnow: SourceAdapter = {
  id: "arbeitnow",
  label: "Arbeitnow",
  kind: "aggregator",
  homepage: "https://www.arbeitnow.com",
  description: "European (mostly Germany) tech jobs, many with visa sponsorship and English-speaking teams.",
  coverage: "Europe: Germany, Netherlands, Austria, Switzerland…",
  terms: "Free public API. Link back to Arbeitnow; personal, non-commercial use.",
  enabledByDefault: true,
  async fetch() {
    const out: NormalizedPosting[] = [];
    for (let page = 1; page <= 3; page++) {
      const data = await getJson<{ data: Record<string, unknown>[]; links?: { next?: string | null } }>(
        `https://www.arbeitnow.com/api/job-board-api?page=${page}`,
      );
      for (const j of data.data ?? []) {
        const location = String(j.location ?? "");
        out.push(
          posting("arbeitnow", "Arbeitnow", {
            sourceJobId: String(j.slug),
            url: String(j.url),
            applyUrl: String(j.url),
            company: String(j.company_name ?? ""),
            title: String(j.title ?? ""),
            location: location || "Germany",
            arrangement: j.remote ? "remote" : detectArrangement(location, String(j.title)),
            countries: location ? detectRegions(location) : ["Europe"],
            employmentType: arr(j.job_types).join(", ") || null,
            salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null, salaryText: null,
            description: htmlToText(j.description as string),
            tags: arr(j.tags),
            postedAt: toIso(j.created_at),
            expiresAt: null,
            meta: { visaSponsorship: arr(j.tags).some((t) => /visa/i.test(t)) || undefined },
          }),
        );
      }
      if (!data.links?.next) break;
    }
    return out;
  },
};

export const himalayas: SourceAdapter = {
  id: "himalayas",
  label: "Himalayas",
  kind: "aggregator",
  homepage: "https://himalayas.app",
  description: "Remote jobs with explicit country and timezone restrictions and salary data.",
  coverage: "Remote, with per-country eligibility",
  terms: "Link back to Himalayas and credit it as the source.",
  enabledByDefault: true,
  async fetch(ctx) {
    const out: NormalizedPosting[] = [];
    const seen = new Set<string>();
    for (const q of ctx.settings.roleKeywords.slice(0, 6)) {
      for (let page = 1; page <= 2; page++) {
        const data = await getJson<{ jobs: Record<string, unknown>[] }>(
          `https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&page=${page}`,
        );
        const jobs = data.jobs ?? [];
        for (const j of jobs) {
          const guid = String(j.guid ?? j.applicationLink);
          if (seen.has(guid)) continue;
          seen.add(guid);
          const restrictions = arr(j.locationRestrictions);
          out.push(
            posting("himalayas", "Himalayas", {
              sourceJobId: guid,
              url: guid,
              applyUrl: safeUrl(j.applicationLink as string) ?? guid,
              company: String(j.companyName ?? ""),
              title: String(j.title ?? ""),
              location: restrictions.length ? `Remote (${restrictions.join(", ")})` : "Remote (worldwide)",
              arrangement: "remote",
              countries: restrictions.length ? detectRegions(restrictions.join(", ")) : ["Worldwide"],
              employmentType: (j.employmentType as string) ?? null,
              salaryMin: (j.minSalary as number) || null,
              salaryMax: (j.maxSalary as number) || null,
              salaryCurrency: (j.currency as string) || null,
              salaryPeriod: (j.salaryPeriod as string) || null,
              salaryText: null,
              description: htmlToText(j.description as string),
              tags: [...arr(j.categories).slice(0, 4), ...arr(j.seniority)],
              postedAt: toIso(j.pubDate),
              expiresAt: toIso(j.expiryDate),
              meta: { locationRestrictions: restrictions, timezoneRestrictions: j.timezoneRestrictions },
            }),
          );
        }
        if (jobs.length < 20) break;
      }
    }
    return out;
  },
};

export const jobicy: SourceAdapter = {
  id: "jobicy",
  label: "Jobicy",
  kind: "aggregator",
  homepage: "https://jobicy.com",
  description: "Remote engineering jobs with geo restrictions and salary ranges.",
  coverage: "Remote: Europe, EMEA, worldwide",
  terms: "Credit Jobicy with a direct link; apply buttons must go to the original job URL.",
  enabledByDefault: true,
  async fetch() {
    const data = await getJson<{ jobs: Record<string, unknown>[] }>("https://jobicy.com/api/v2/remote-jobs?count=100&industry=engineering");
    return (data.jobs ?? []).map((j) => {
      const geo = String(j.jobGeo ?? "");
      return posting("jobicy", "Jobicy", {
        sourceJobId: String(j.id),
        url: String(j.url),
        applyUrl: String(j.url),
        company: String(j.companyName ?? ""),
        title: String(j.jobTitle ?? "").replace(/\s*\|.*$/, ""),
        location: geo ? `Remote (${geo.replace(/\s+/g, " ")})` : "Remote",
        arrangement: "remote",
        countries: /anywhere/i.test(geo) ? ["Worldwide"] : detectRegions(geo),
        employmentType: arr(j.jobType).join(", ") || null,
        salaryMin: (j.salaryMin as number) || null,
        salaryMax: (j.salaryMax as number) || null,
        salaryCurrency: (j.salaryCurrency as string) || null,
        salaryPeriod: (j.salaryPeriod as string) || null,
        salaryText: null,
        description: htmlToText(j.jobDescription as string),
        tags: [String(j.jobLevel ?? ""), ...arr(j.jobIndustry)].filter(Boolean),
        postedAt: toIso(j.pubDate),
        expiresAt: toIso(j.expiryDate),
      });
    });
  },
};

export const remoteok: SourceAdapter = {
  id: "remoteok",
  label: "Remote OK",
  kind: "aggregator",
  homepage: "https://remoteok.com",
  description: "Large remote job board (latest ~100 postings per fetch).",
  coverage: "Remote, global",
  terms: "Link back to the Remote OK listing and mention Remote OK as the source.",
  enabledByDefault: true,
  async fetch() {
    const data = await getJson<Record<string, unknown>[]>("https://remoteok.com/api");
    return data
      .filter((j) => j.id && j.position)
      .map((j) => {
        const location = String(j.location ?? "");
        return posting("remoteok", "Remote OK", {
          sourceJobId: String(j.id),
          url: String(j.url),
          applyUrl: safeUrl(j.apply_url as string) ?? String(j.url),
          company: String(j.company ?? ""),
          title: String(j.position ?? ""),
          location: location ? `Remote (${location})` : "Remote",
          arrangement: "remote",
          countries: !location || /worldwide|anywhere/i.test(location) ? ["Worldwide"] : detectRegions(location),
          employmentType: null,
          salaryMin: (j.salary_min as number) || null,
          salaryMax: (j.salary_max as number) || null,
          salaryCurrency: j.salary_min ? "USD" : null,
          salaryPeriod: j.salary_min ? "year" : null,
          salaryText: null,
          description: htmlToText(j.description as string),
          tags: arr(j.tags),
          postedAt: toIso(j.date),
          expiresAt: null,
        });
      });
  },
};

interface HnHit { objectID: string; comment_text?: string; created_at?: string; author?: string }

export const hackerNews: SourceAdapter = {
  id: "hn-whoishiring",
  label: "Hacker News: Who is hiring?",
  kind: "community",
  homepage: "https://news.ycombinator.com/submitted?id=whoishiring",
  description: "Monthly thread where hiring companies post directly (no recruiters allowed). Unstructured, so parsed best-effort.",
  coverage: "Global; many remote-friendly startups",
  terms: "Public Algolia HN API. Posts link to the original comment.",
  enabledByDefault: true,
  async fetch() {
    const stories = await getJson<{ hits: { objectID: string; title: string }[] }>(
      "https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=6",
    );
    const story = stories.hits.find((h) => /who is hiring/i.test(h.title));
    if (!story) return [];
    const data = await getJson<{ hits: HnHit[] }>(
      `https://hn.algolia.com/api/v1/search_by_date?tags=comment,story_${story.objectID}&hitsPerPage=1000`,
    );
    const out: NormalizedPosting[] = [];
    for (const h of data.hits) {
      if (!h.comment_text) continue;
      const text = htmlToText(h.comment_text);
      const first = text.split("\n")[0];
      const parts = first.split("|").map((x) => x.trim()).filter(Boolean);
      if (parts.length < 3) continue; // top-level posts follow "Company | Role | Location | …"
      const company = parts[0].replace(/\(.*?\)/g, "").trim();
      const role = parts.find((p, i) => i > 0 && /\b(engineer|developer|swe|devops|sre|full[- ]?stack|backend|frontend)\b/i.test(p)) ?? parts[1];
      const location = parts.find((p, i) => i > 0 && p !== role && (/\b(remote|onsite|hybrid)\b/i.test(p) || detectRegions(p).length > 0)) ?? "";
      const url = `https://news.ycombinator.com/item?id=${h.objectID}`;
      out.push(
        posting("hn-whoishiring", "Hacker News", {
          sourceJobId: h.objectID,
          url,
          applyUrl: null,
          company,
          title: role.length > 120 ? role.slice(0, 117) + "…" : role,
          location,
          arrangement: detectArrangement(first),
          employmentType: null,
          salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null,
          salaryText: (/[$€£]\s?\d[\d,.]*k?\s?[-–]\s?[$€£]?\s?\d[\d,.]*k?/i.exec(first) ?? [null])[0],
          description: text,
          tags: ["HN Who is hiring"],
          postedAt: toIso(h.created_at),
          expiresAt: null,
          meta: { thread: story.title, author: h.author },
        }),
      );
    }
    return out;
  },
};

// ── Sources that need (free) API keys ──────────────────────────────────────

const ADZUNA_COUNTRIES = ["gb", "de", "nl", "fr", "pl", "es", "at", "be", "ch", "it"];

export const adzuna: SourceAdapter = {
  id: "adzuna",
  label: "Adzuna",
  kind: "keyed",
  homepage: "https://developer.adzuna.com",
  description: "Large European job search engine (aggregates company sites and boards). Descriptions are snippets; open the listing for full text.",
  coverage: "UK, DE, NL, FR, PL, ES, AT, BE, CH, IT",
  requiresEnv: ["ADZUNA_APP_ID", "ADZUNA_APP_KEY"],
  terms: "Free developer key. Respect the 250 calls/day limit; link back to Adzuna.",
  enabledByDefault: true,
  async fetch(ctx) {
    const out: NormalizedPosting[] = [];
    const id = process.env.ADZUNA_APP_ID!;
    const key = process.env.ADZUNA_APP_KEY!;
    const what = ctx.settings.roleKeywords.slice(0, 5).map((k) => k.toLowerCase()).join(" ").split(" ");
    const whatOr = [...new Set(what)].filter((w) => !["engineer", "developer"].includes(w)).join(" ");
    for (const c of ADZUNA_COUNTRIES) {
      const url = `https://api.adzuna.com/v1/api/jobs/${c}/search/1?app_id=${id}&app_key=${key}&results_per_page=50&what=engineer&what_or=${encodeURIComponent(whatOr)}&max_days_old=${ctx.settings.maxAgeDays || 30}&content-type=application/json`;
      const data = await getJson<{ results: Record<string, unknown>[] }>(url);
      for (const j of data.results ?? []) {
        const loc = (j.location as { display_name?: string })?.display_name ?? c.toUpperCase();
        out.push(
          posting("adzuna", "Adzuna", {
            sourceJobId: String(j.id),
            url: String(j.redirect_url),
            applyUrl: String(j.redirect_url),
            company: (j.company as { display_name?: string })?.display_name ?? "",
            title: htmlToText(String(j.title ?? "")),
            location: loc,
            countries: detectRegions(`${loc} ${c === "gb" ? "united kingdom" : ""}`).concat("Europe"),
            employmentType: (j.contract_time as string) ?? null,
            salaryMin: (j.salary_min as number) || null,
            salaryMax: (j.salary_max as number) || null,
            salaryCurrency: c === "gb" ? "GBP" : c === "ch" ? "CHF" : c === "pl" ? "PLN" : "EUR",
            salaryPeriod: j.salary_min ? "year" : null,
            salaryText: j.salary_is_predicted === "1" ? "Adzuna estimate" : null,
            description: htmlToText(String(j.description ?? "")),
            tags: [(j.category as { label?: string })?.label].filter(Boolean) as string[],
            postedAt: toIso(j.created),
            expiresAt: null,
            meta: { descriptionIsSnippet: true },
          }),
        );
      }
    }
    return out;
  },
};

export const jsearch: SourceAdapter = {
  id: "jsearch",
  label: "JSearch (Google for Jobs)",
  kind: "keyed",
  homepage: "https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch",
  description:
    "Licensed aggregation of Google for Jobs: surfaces listings from LinkedIn, Indeed, Glassdoor, Bayt, GulfTalent and company sites without scraping them yourself.",
  coverage: "Global incl. UAE & Gulf, Europe",
  requiresEnv: ["JSEARCH_API_KEY"],
  terms: "RapidAPI plan limits apply (free tier ~200 requests/month). Queries are kept small.",
  enabledByDefault: true,
  async fetch(ctx) {
    const out: NormalizedPosting[] = [];
    const regions = ctx.settings.regions.filter((r) => r !== "Remote").slice(0, 3);
    const roles = ctx.settings.roleKeywords.slice(0, 3);
    const queries = roles.flatMap((r) => [
      ...regions.map((g) => `${r} in ${g === "United Arab Emirates" ? "Dubai, UAE" : g}`),
      ...(ctx.settings.includeRemote ? [`${r} remote`] : []),
    ]);
    for (const query of queries.slice(0, 8)) {
      const data = await getJson<{ data: Record<string, unknown>[] }>(
        `https://jsearch.p.rapidapi.com/search?query=${encodeURIComponent(query)}&page=1&num_pages=1&date_posted=month`,
        { headers: { "X-RapidAPI-Key": process.env.JSEARCH_API_KEY!, "X-RapidAPI-Host": "jsearch.p.rapidapi.com" } },
      );
      for (const j of data.data ?? []) {
        const location = [j.job_city, j.job_state, j.job_country].filter(Boolean).join(", ");
        const applyOptions = (j.apply_options as { publisher?: string; apply_link?: string }[] | undefined) ?? [];
        const publisher = String(j.job_publisher ?? "web");
        const url = safeUrl(j.job_google_link as string) ?? safeUrl(j.job_apply_link as string) ?? "";
        if (!url) continue;
        const p = posting("jsearch", `Google for Jobs via ${publisher}`, {
          sourceJobId: String(j.job_id),
          url,
          applyUrl: safeUrl(j.job_apply_link as string),
          company: String(j.employer_name ?? ""),
          title: String(j.job_title ?? ""),
          location: j.job_is_remote ? `Remote${location ? ` (${location})` : ""}` : location,
          arrangement: j.job_is_remote ? "remote" : detectArrangement(location, String(j.job_title)),
          employmentType: (j.job_employment_type as string) ?? null,
          salaryMin: (j.job_min_salary as number) || null,
          salaryMax: (j.job_max_salary as number) || null,
          salaryCurrency: (j.job_salary_currency as string) || null,
          salaryPeriod: (j.job_salary_period as string) || null,
          salaryText: null,
          description: String(j.job_description ?? ""),
          tags: [publisher],
          postedAt: toIso(j.job_posted_at_datetime_utc),
          expiresAt: toIso(j.job_offer_expiration_datetime_utc),
          meta: { publisher },
        });
        for (const o of applyOptions.slice(0, 4)) {
          const u = safeUrl(o.apply_link);
          if (u && !p.links.some((l) => l.url === u)) p.links.push({ label: `Apply via ${o.publisher ?? "link"}`, url: u, kind: "apply" });
        }
        out.push(p);
      }
    }
    return out;
  },
};
