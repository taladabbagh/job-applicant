import type { NormalizedPosting } from "../repo";
import { detectArrangement, detectRegions, htmlToText, safeUrl, toIso } from "../text";
import type { CompanyBoard } from "../types";
import { getJson } from "./http";
import { titleMatches } from "./filter";
import type { SourceAdapter, SourceContext } from "./types";

// Official public job-board APIs that companies expose for their own career
// pages. These are the most reliable source: first-party, current, with the
// real apply URL. No scraping involved.

function base(board: CompanyBoard, partial: Partial<NormalizedPosting> & Pick<NormalizedPosting, "title" | "url">): NormalizedPosting {
  const location = partial.location ?? "";
  const description = partial.description ?? "";
  return {
    source: board.ats,
    sourceJobId: partial.sourceJobId ?? null,
    url: partial.url,
    applyUrl: partial.applyUrl ?? partial.url,
    company: partial.company || board.name,
    title: partial.title,
    location,
    arrangement: partial.arrangement ?? detectArrangement(location, partial.title),
    countries: partial.countries ?? detectRegions(location),
    employmentType: partial.employmentType ?? null,
    salaryMin: partial.salaryMin ?? null,
    salaryMax: partial.salaryMax ?? null,
    salaryCurrency: partial.salaryCurrency ?? null,
    salaryPeriod: partial.salaryPeriod ?? null,
    salaryText: partial.salaryText ?? null,
    description,
    tags: partial.tags ?? [],
    postedAt: partial.postedAt ?? null,
    expiresAt: partial.expiresAt ?? null,
    links: [
      { label: `${board.name} careers (${board.ats})`, url: partial.url, kind: "listing" },
      ...(partial.applyUrl && partial.applyUrl !== partial.url ? [{ label: "Apply page", url: partial.applyUrl, kind: "apply" as const }] : []),
    ],
    meta: { board: board.slug, ...(partial.meta ?? {}) },
  };
}

interface GhJob {
  id: number; title: string; absolute_url: string; location?: { name?: string }; content?: string;
  updated_at?: string; first_published?: string; company_name?: string; application_deadline?: string | null;
  departments?: { name: string }[]; include_ai_disclaimer?: boolean | null; ai_disclaimer?: string | null;
  ai_opt_out_request_url?: string | null;
}

async function greenhouse(b: CompanyBoard, ctx: SourceContext): Promise<NormalizedPosting[]> {
  const data = await getJson<{ jobs: GhJob[] }>(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(b.slug)}/jobs?content=true`);
  return data.jobs
    .filter((j) => titleMatches(j.title, ctx.settings))
    .map((j) => {
      const location = j.location?.name ?? "";
      const description = htmlToText(j.content);
      return base(b, {
        sourceJobId: String(j.id),
        title: j.title,
        url: j.absolute_url,
        applyUrl: j.absolute_url,
        company: j.company_name || b.name,
        location,
        arrangement: detectArrangement(location, j.title, description.slice(0, 1500)),
        description,
        tags: (j.departments ?? []).map((d) => d.name),
        postedAt: toIso(j.first_published ?? j.updated_at),
        expiresAt: toIso(j.application_deadline),
        meta: {
          aiPolicy: j.include_ai_disclaimer ? { disclaimer: htmlToText(j.ai_disclaimer ?? ""), optOutUrl: j.ai_opt_out_request_url } : undefined,
        },
      });
    });
}

interface LeverJob {
  id: string; text: string; hostedUrl: string; applyUrl: string; createdAt?: number; workplaceType?: string; country?: string;
  categories?: { location?: string; commitment?: string; team?: string; allLocations?: string[] };
  descriptionPlain?: string; additionalPlain?: string; lists?: { text: string; content: string }[];
  salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
}

async function lever(b: CompanyBoard, ctx: SourceContext): Promise<NormalizedPosting[]> {
  const data = await getJson<LeverJob[]>(`https://api.lever.co/v0/postings/${encodeURIComponent(b.slug)}?mode=json`);
  return data
    .filter((j) => titleMatches(j.text, ctx.settings))
    .map((j) => {
      const location = (j.categories?.allLocations?.length ? j.categories.allLocations.join(" / ") : j.categories?.location) ?? "";
      const description = [
        j.descriptionPlain ?? "",
        ...(j.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`),
        j.additionalPlain ?? "",
      ].join("\n\n").trim();
      const wt = (j.workplaceType ?? "").toLowerCase();
      return base(b, {
        sourceJobId: j.id,
        title: j.text,
        url: j.hostedUrl,
        applyUrl: j.applyUrl,
        location,
        arrangement: wt === "remote" ? "remote" : wt === "hybrid" ? "hybrid" : wt === "onsite" || wt === "on-site" ? "onsite" : detectArrangement(location, j.text),
        employmentType: j.categories?.commitment ?? null,
        description,
        tags: [j.categories?.team].filter(Boolean) as string[],
        postedAt: toIso(j.createdAt),
        salaryMin: j.salaryRange?.min ?? null,
        salaryMax: j.salaryRange?.max ?? null,
        salaryCurrency: j.salaryRange?.currency ?? null,
        salaryPeriod: j.salaryRange?.interval ?? null,
      });
    });
}

interface AshbyJob {
  id: string; title: string; location?: string; secondaryLocations?: { location?: string }[]; isRemote?: boolean;
  workplaceType?: string; jobUrl: string; applyUrl?: string; descriptionHtml?: string; descriptionPlain?: string;
  publishedAt?: string; employmentType?: string; isListed?: boolean; department?: string; team?: string;
  compensation?: { compensationTierSummary?: string; summaryComponents?: { compensationType?: string; interval?: string; currencyCode?: string; minValue?: number; maxValue?: number }[] };
  address?: { postalAddress?: { addressCountry?: string } };
}

async function ashby(b: CompanyBoard, ctx: SourceContext): Promise<NormalizedPosting[]> {
  const data = await getJson<{ jobs: AshbyJob[] }>(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(b.slug)}?includeCompensation=true`);
  return data.jobs
    .filter((j) => j.isListed !== false && titleMatches(j.title, ctx.settings))
    .map((j) => {
      const locs = [j.location, ...(j.secondaryLocations ?? []).map((l) => l.location)].filter(Boolean) as string[];
      const location = [...locs, j.address?.postalAddress?.addressCountry].filter(Boolean).join(" / ");
      const salary = j.compensation?.summaryComponents?.find((c) => c.compensationType === "Salary");
      const wt = (j.workplaceType ?? "").toLowerCase();
      return base(b, {
        sourceJobId: j.id,
        title: j.title,
        url: j.jobUrl,
        applyUrl: j.applyUrl ?? j.jobUrl,
        location,
        arrangement: j.isRemote || wt === "remote" ? "remote" : wt === "hybrid" ? "hybrid" : wt === "onsite" ? "onsite" : detectArrangement(location),
        employmentType: j.employmentType ?? null,
        description: j.descriptionPlain?.trim() || htmlToText(j.descriptionHtml),
        tags: [j.department, j.team].filter(Boolean) as string[],
        postedAt: toIso(j.publishedAt),
        salaryMin: salary?.minValue ?? null,
        salaryMax: salary?.maxValue ?? null,
        salaryCurrency: salary?.currencyCode ?? null,
        salaryPeriod: salary?.interval ?? null,
        salaryText: j.compensation?.compensationTierSummary ?? null,
      });
    });
}

interface WorkableJob {
  title: string; shortcode: string; url?: string; shortlink?: string; application_url?: string; telecommuting?: boolean;
  employment_type?: string; published_on?: string; created_at?: string; country?: string; city?: string; description?: string;
  locations?: { country?: string; city?: string; region?: string }[]; department?: string;
}

async function workable(b: CompanyBoard, ctx: SourceContext): Promise<NormalizedPosting[]> {
  const data = await getJson<{ name?: string; jobs: WorkableJob[] }>(`https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(b.slug)}?details=true`);
  return (data.jobs ?? [])
    .filter((j) => titleMatches(j.title, ctx.settings))
    .map((j) => {
      const location = (j.locations?.length ? j.locations.map((l) => [l.city, l.country].filter(Boolean).join(", ")).join(" / ") : [j.city, j.country].filter(Boolean).join(", "));
      const url = j.url ?? j.shortlink ?? `https://apply.workable.com/${b.slug}/j/${j.shortcode}/`;
      return base(b, {
        sourceJobId: j.shortcode,
        title: j.title,
        url,
        applyUrl: j.application_url ?? url,
        company: data.name || b.name,
        location,
        arrangement: j.telecommuting ? "remote" : detectArrangement(location, j.title),
        employmentType: j.employment_type ?? null,
        description: htmlToText(j.description),
        tags: [j.department].filter(Boolean) as string[],
        postedAt: toIso(j.published_on ?? j.created_at),
      });
    });
}

interface SrPosting {
  id: string; name: string; releasedDate?: string; company?: { name?: string };
  location?: { city?: string; country?: string; remote?: boolean; hybrid?: boolean; fullLocation?: string };
  typeOfEmployment?: { label?: string };
}
interface SrDetail { jobAd?: { sections?: Record<string, { title?: string; text?: string }> }; applyUrl?: string; postingUrl?: string }

async function smartrecruiters(b: CompanyBoard, ctx: SourceContext): Promise<NormalizedPosting[]> {
  const out: NormalizedPosting[] = [];
  const keywords = ctx.settings.roleKeywords.slice(0, 4);
  const seen = new Set<string>();
  for (const q of keywords.length ? keywords : [""]) {
    const data = await getJson<{ content: SrPosting[] }>(
      `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(b.slug)}/postings?limit=50&q=${encodeURIComponent(q)}`,
    );
    for (const p of data.content ?? []) {
      if (seen.has(p.id) || !titleMatches(p.name, ctx.settings)) continue;
      seen.add(p.id);
      if (seen.size > 25) break; // detail calls are per posting: stay polite
      const d = await getJson<SrDetail>(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(b.slug)}/postings/${p.id}`);
      const description = Object.values(d.jobAd?.sections ?? {})
        .map((s) => `${s.title ?? ""}\n${htmlToText(s.text)}`)
        .join("\n\n")
        .trim();
      const location = p.location?.fullLocation ?? [p.location?.city, p.location?.country].filter(Boolean).join(", ");
      const url = safeUrl(d.postingUrl) ?? `https://jobs.smartrecruiters.com/${b.slug}/${p.id}`;
      out.push(
        base(b, {
          sourceJobId: p.id,
          title: p.name,
          url,
          applyUrl: safeUrl(d.applyUrl) ?? url,
          company: p.company?.name || b.name,
          location,
          arrangement: p.location?.remote ? "remote" : p.location?.hybrid ? "hybrid" : "onsite",
          employmentType: p.typeOfEmployment?.label ?? null,
          description,
          postedAt: toIso(p.releasedDate),
        }),
      );
    }
  }
  return out;
}

const FETCHERS: Record<CompanyBoard["ats"], (b: CompanyBoard, ctx: SourceContext) => Promise<NormalizedPosting[]>> = {
  greenhouse,
  lever,
  ashby,
  workable,
  smartrecruiters,
};

export async function fetchBoard(b: CompanyBoard, ctx: SourceContext) {
  return FETCHERS[b.ats](b, ctx);
}

export const companyBoardsAdapter: SourceAdapter = {
  id: "company-boards",
  label: "Company career pages",
  kind: "company",
  homepage: "https://developers.greenhouse.io/job-board.html",
  description:
    "First-party job boards of companies you follow (Greenhouse, Lever, Ashby, Workable, SmartRecruiters public APIs). Most reliable: always the real, current listing and apply page.",
  coverage: "Any company using these ATSs. Add companies on the Sources page.",
  enabledByDefault: true,
  async fetch(ctx) {
    // Board errors are collected per company so one broken slug doesn't stop the rest.
    const all: NormalizedPosting[] = [];
    const errors: string[] = [];
    for (const b of ctx.settings.boards.filter((x) => x.enabled)) {
      try {
        const jobs = await fetchBoard(b, ctx);
        all.push(...jobs);
        ctx.log(`${b.name}: ${jobs.length} relevant`);
      } catch (e) {
        errors.push(`${b.name} (${b.ats}/${b.slug}): ${(e as Error).message}`);
      }
    }
    if (errors.length) ctx.log(`Board errors: ${errors.join("; ")}`);
    return all;
  },
};
