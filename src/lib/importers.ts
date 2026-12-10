import { aiConfigured } from "./ai/client";
import { extractJobFromText, extractProfileFromCv } from "./ai/extract";
import { EMPTY_PROFILE, newId, type Profile } from "./profile-schema";
import type { NormalizedPosting } from "./repo";
import { getJson, getText } from "./sources/http";
import { detectArrangement, detectRegions, htmlToText, safeUrl, toIso } from "./text";

// ── CV import ──────────────────────────────────────────────────────────────

export async function fileToText(name: string, bytes: Buffer): Promise<string> {
  const lower = name.toLowerCase();
  if (lower.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    return (await mammoth.extractRawText({ buffer: bytes })).value;
  }
  if (lower.endsWith(".pdf")) {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const { text } = await extractText(pdf, { mergePages: true });
    return Array.isArray(text) ? text.join("\n") : text;
  }
  return bytes.toString("utf8").replace(/^﻿/, "");
}

/** Builds a profile from CV text, keeping your preferences / authorization / answers. */
export async function profileFromCv(text: string, current: Profile): Promise<Profile> {
  const x = await extractProfileFromCv(text);
  return {
    ...EMPTY_PROFILE,
    ...current,
    basics: { ...x.basics, summary: x.basics.summary || current.basics.summary },
    skills: x.skills,
    experience: x.experience.map((e) => ({ id: newId("exp"), ...e })),
    projects: x.projects.map((p) => ({ id: newId("proj"), ...p })),
    education: x.education.map((e) => ({ id: newId("edu"), ...e })),
    certifications: x.certifications.map((c) => ({ id: newId("cert"), ...c })),
    languages: x.languages,
    achievements: x.achievements,
  };
}

// ── Job import (single URL or pasted text) ────────────────────────────────

interface JsonLdJob {
  "@type"?: string | string[];
  title?: string;
  description?: string;
  datePosted?: string;
  validThrough?: string;
  employmentType?: string | string[];
  hiringOrganization?: { name?: string; sameAs?: string } | string;
  jobLocation?: { address?: { addressLocality?: string; addressRegion?: string; addressCountry?: string | { name?: string } } } | { address?: unknown }[];
  jobLocationType?: string;
  applicantLocationRequirements?: { name?: string } | { name?: string }[];
  baseSalary?: { currency?: string; value?: { minValue?: number; maxValue?: number; value?: number; unitText?: string } };
  url?: string;
  identifier?: { value?: string } | string;
}

function findJobPosting(html: string): JsonLdJob | null {
  const blocks = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of blocks) {
    try {
      const data = JSON.parse(m[1].trim());
      const queue: unknown[] = Array.isArray(data) ? [...data] : [data];
      while (queue.length) {
        const item = queue.shift() as Record<string, unknown> | null;
        if (!item || typeof item !== "object") continue;
        const t = item["@type"];
        if (t === "JobPosting" || (Array.isArray(t) && t.includes("JobPosting"))) return item as JsonLdJob;
        if (Array.isArray(item["@graph"])) queue.push(...(item["@graph"] as unknown[]));
      }
    } catch {
      /* ignore malformed JSON-LD */
    }
  }
  return null;
}

function locationFromLd(ld: JsonLdJob): string {
  const locs = Array.isArray(ld.jobLocation) ? ld.jobLocation : ld.jobLocation ? [ld.jobLocation] : [];
  const parts = locs.map((l) => {
    const a = (l as { address?: Record<string, unknown> }).address ?? {};
    const country = typeof a.addressCountry === "object" ? (a.addressCountry as { name?: string })?.name : a.addressCountry;
    return [a.addressLocality, a.addressRegion, country].filter(Boolean).join(", ");
  });
  const remote = ld.jobLocationType === "TELECOMMUTE";
  const req = Array.isArray(ld.applicantLocationRequirements) ? ld.applicantLocationRequirements : ld.applicantLocationRequirements ? [ld.applicantLocationRequirements] : [];
  const reqText = req.map((r) => r.name).filter(Boolean).join(", ");
  return [remote ? `Remote${reqText ? ` (${reqText})` : ""}` : "", ...parts].filter(Boolean).join(" / ");
}

function sourceFromUrl(u: URL): string {
  const h = u.hostname.replace(/^www\./, "");
  if (h.includes("linkedin.")) return "linkedin";
  if (h.includes("wellfound.") || h.includes("angel.co")) return "wellfound";
  if (h.includes("indeed.")) return "indeed";
  if (h.includes("glassdoor.")) return "glassdoor";
  if (h.includes("bayt.")) return "bayt";
  return "manual";
}

async function fromAtsUrl(u: URL): Promise<NormalizedPosting | null> {
  const parts = u.pathname.split("/").filter(Boolean);
  const host = u.hostname;
  const mk = (p: Partial<NormalizedPosting> & Pick<NormalizedPosting, "title" | "company" | "url" | "source">): NormalizedPosting => ({
    sourceJobId: null, applyUrl: p.url, location: "", arrangement: "unknown", countries: [], employmentType: null,
    salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null, salaryText: null, description: "",
    tags: [], postedAt: null, expiresAt: null, links: [{ label: "Listing", url: p.url, kind: "listing" }], meta: {}, ...p,
  });
  if (/greenhouse\.io$/.test(host)) {
    const i = parts.indexOf("jobs");
    const slug = parts[0];
    const id = i >= 0 ? parts[i + 1] : u.searchParams.get("gh_jid");
    if (!slug || !id) return null;
    const j = await getJson<{ id: number; title: string; absolute_url: string; location?: { name?: string }; content?: string; company_name?: string; first_published?: string }>(
      `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${id}`,
    );
    const location = j.location?.name ?? "";
    const description = htmlToText(j.content);
    return mk({ source: "greenhouse", sourceJobId: String(j.id), title: j.title, company: j.company_name ?? slug, url: j.absolute_url, location, arrangement: detectArrangement(location, description.slice(0, 1200)), countries: detectRegions(location), description, postedAt: toIso(j.first_published), meta: { board: slug } });
  }
  if (host === "jobs.lever.co" && parts.length >= 2) {
    const j = await getJson<{ id: string; text: string; hostedUrl: string; applyUrl: string; categories?: { location?: string; commitment?: string }; descriptionPlain?: string; lists?: { text: string; content: string }[]; additionalPlain?: string; createdAt?: number; workplaceType?: string }>(
      `https://api.lever.co/v0/postings/${parts[0]}/${parts[1]}`,
    );
    const location = j.categories?.location ?? "";
    const description = [j.descriptionPlain ?? "", ...(j.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content)}`), j.additionalPlain ?? ""].join("\n\n").trim();
    return mk({ source: "lever", sourceJobId: j.id, title: j.text, company: parts[0], url: j.hostedUrl, applyUrl: j.applyUrl, location, arrangement: (j.workplaceType as NormalizedPosting["arrangement"]) || detectArrangement(location), countries: detectRegions(location), employmentType: j.categories?.commitment ?? null, description, postedAt: toIso(j.createdAt) });
  }
  if (host === "jobs.ashbyhq.com" && parts.length >= 2) {
    const data = await getJson<{ jobs: { id: string; title: string; location?: string; jobUrl: string; applyUrl?: string; descriptionPlain?: string; isRemote?: boolean; publishedAt?: string; employmentType?: string }[] }>(
      `https://api.ashbyhq.com/posting-api/job-board/${parts[0]}?includeCompensation=true`,
    );
    const j = data.jobs.find((x) => x.id === parts[1]);
    if (!j) return null;
    const location = j.location ?? "";
    return mk({ source: "ashby", sourceJobId: j.id, title: j.title, company: parts[0], url: j.jobUrl, applyUrl: j.applyUrl ?? j.jobUrl, location, arrangement: j.isRemote ? "remote" : detectArrangement(location), countries: detectRegions(location), employmentType: j.employmentType ?? null, description: j.descriptionPlain ?? "", postedAt: toIso(j.publishedAt) });
  }
  return null;
}

export interface ImportInput {
  url?: string;
  text?: string;
  title?: string;
  company?: string;
  location?: string;
}

export async function importJob(input: ImportInput): Promise<{ posting: NormalizedPosting; method: string }> {
  const url = safeUrl(input.url ?? null);
  const parsedUrl = url ? new URL(url) : null;

  if (parsedUrl && !input.text) {
    const ats = await fromAtsUrl(parsedUrl).catch(() => null);
    if (ats) return { posting: ats, method: `Official ${ats.source} API` };
  }

  let pageText = input.text?.trim() ?? "";
  let ld: JsonLdJob | null = null;
  let finalUrl = url;
  if (parsedUrl && !pageText) {
    try {
      const page = await getText(parsedUrl.toString());
      finalUrl = page.finalUrl;
      ld = findJobPosting(page.text);
      if (!ld) pageText = htmlToText(page.text.replace(/<(nav|header|footer)[\s\S]*?<\/\1>/gi, ""));
    } catch (e) {
      throw new Error(
        `Could not load the page (${(e as Error).message}). Many boards (LinkedIn, Wellfound, Indeed) block automated access: open the listing, copy the full text, and paste it instead.`,
      );
    }
  }

  const source = parsedUrl ? sourceFromUrl(parsedUrl) : "manual";
  const base = {
    source,
    sourceJobId: null,
    url: finalUrl ?? `manual:${Date.now()}`,
    tags: [] as string[],
    expiresAt: null,
    salaryMin: null as number | null,
    salaryMax: null as number | null,
    salaryCurrency: null as string | null,
    salaryPeriod: null as string | null,
    meta: { importedManually: true } as Record<string, unknown>,
  };

  if (ld) {
    const org = typeof ld.hiringOrganization === "string" ? ld.hiringOrganization : ld.hiringOrganization?.name;
    const location = locationFromLd(ld);
    const description = htmlToText(ld.description);
    const v = ld.baseSalary?.value;
    return {
      method: "schema.org JobPosting data on the page",
      posting: {
        ...base,
        applyUrl: finalUrl,
        company: input.company || org || "",
        title: input.title || ld.title || "",
        location: input.location || location,
        arrangement: ld.jobLocationType === "TELECOMMUTE" ? "remote" : detectArrangement(location, description.slice(0, 1500)),
        countries: detectRegions(location),
        employmentType: Array.isArray(ld.employmentType) ? ld.employmentType.join(", ") : ld.employmentType ?? null,
        salaryMin: v?.minValue ?? v?.value ?? null,
        salaryMax: v?.maxValue ?? null,
        salaryCurrency: ld.baseSalary?.currency ?? null,
        salaryPeriod: v?.unitText ?? null,
        salaryText: null,
        description,
        postedAt: toIso(ld.datePosted),
        expiresAt: toIso(ld.validThrough),
        links: [{ label: `Listing (${source})`, url: finalUrl!, kind: "listing" }],
      },
    };
  }

  if (!pageText) throw new Error("Nothing to import: provide a URL or paste the job description.");

  if (aiConfigured()) {
    const x = await extractJobFromText(pageText, finalUrl);
    if (!x.isJobPosting) throw new Error("That page does not look like a job posting. Paste the description text instead.");
    const location = input.location || x.location;
    return {
      method: "AI extraction from page text",
      posting: {
        ...base,
        applyUrl: safeUrl(x.applyUrl) ?? finalUrl,
        company: input.company || x.company,
        title: input.title || x.title,
        location,
        arrangement: x.workArrangement,
        countries: detectRegions(location),
        employmentType: x.employmentType || null,
        salaryText: x.salaryText || null,
        description: x.description,
        postedAt: null,
        links: finalUrl ? [{ label: `Listing (${source})`, url: finalUrl, kind: "listing" }] : [],
      },
    };
  }

  if (!input.title || !input.company)
    throw new Error("Without AI configured, enter the job title and company along with the pasted text.");
  const location = input.location ?? "";
  return {
    method: "Pasted text (manual fields)",
    posting: {
      ...base,
      applyUrl: finalUrl,
      company: input.company,
      title: input.title,
      location,
      arrangement: detectArrangement(location, pageText.slice(0, 1500)),
      countries: detectRegions(location),
      employmentType: null,
      salaryText: null,
      description: pageText,
      postedAt: null,
      links: finalUrl ? [{ label: `Listing (${source})`, url: finalUrl, kind: "listing" }] : [],
    },
  };
}
