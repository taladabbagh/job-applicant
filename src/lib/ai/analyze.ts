import { z } from "zod";
import { getJob, getProfile, saveAnalysis } from "../repo";
import type { AiAnalysis, AiResearch } from "../types";
import { structured, WEB_RESEARCH, webResearch } from "./client";
import { jobForPrompt, profileForPrompt } from "./prompt-context";

const Basis = z.enum(["verified", "inferred", "unknown"]);
const Fact = z.object({
  value: z.string().describe("Short answer. Use 'Not stated' when unknown."),
  basis: Basis,
  sources: z.array(z.string()).describe("URLs supporting the value. The listing URL counts for facts stated in the listing."),
});
const Requirement = z.object({
  item: z.string(),
  candidateMeets: z.enum(["yes", "partial", "no", "unclear"]),
  evidence: z.string().describe("Concrete evidence from the candidate profile, or why it is missing."),
});

export const AnalysisSchema = z.object({
  company: z.object({
    summary: z.string().describe("2-3 sentences: what the company does and for whom."),
    industry: z.string(),
    sizeAndStage: z.string(),
    facts: z.array(z.object({ statement: z.string(), basis: Basis, sources: z.array(z.string()) })),
  }),
  role: z.object({
    summary: z.string().describe("What the person will actually do day to day, in plain words."),
    responsibilities: z.array(z.string()),
    seniority: z.string(),
    teamContext: z.string(),
  }),
  requirements: z.object({ required: z.array(Requirement), preferred: z.array(Requirement) }),
  technologies: z.array(z.string()),
  logistics: z.object({
    location: Fact,
    workArrangement: Fact,
    salary: Fact,
    employmentType: Fact,
    visaSponsorship: Fact,
    workAuthorization: Fact,
    relocationSupport: Fact,
  }),
  applicationRequirements: z.array(z.string()).describe("What the application asks for: CV, cover letter, portfolio, questions, tests, deadlines."),
  match: z.object({
    overallScore: z.number().describe("0-100, calibrated per the rubric."),
    confidence: z.enum(["low", "medium", "high"]),
    scoreBreakdown: z.array(
      z.object({ dimension: z.string(), score: z.number(), weight: z.number(), reasoning: z.string() }),
    ),
    strengths: z.array(z.object({ point: z.string(), evidence: z.string() })),
    gaps: z.array(z.object({ point: z.string(), severity: z.enum(["blocker", "major", "minor"]), mitigation: z.string() })),
    relevantExperience: z.array(z.object({ item: z.string(), why: z.string() })),
    weaknesses: z.array(z.string()),
  }),
  recommendation: z.object({
    decision: z.enum(["strong_apply", "apply", "consider", "skip"]),
    reasoning: z.string(),
    improveChances: z.array(z.string()),
  }),
  legitimacy: z.object({
    assessment: z.enum(["looks_legitimate", "some_concerns", "suspicious"]),
    signals: z.array(z.string()),
  }),
  aiPolicy: z.object({
    mentioned: z.boolean(),
    details: z.string().describe("Employer's stated policy on AI use by applicants, or 'No policy found'."),
  }),
  questionsForCandidate: z.array(z.string()).describe("Missing facts about the candidate that would change the assessment."),
});

const RESEARCH_SYSTEM = `You research employers for a job seeker. Be factual and cite sources.
Rules:
- Use web search to verify. Prefer the company's own site, its careers page, reputable press, and official registries.
- Report only what sources say. If something cannot be found, say "not found". Never guess numbers.
- Keep it compact: short bullet points grouped under headings.`;

function researchPrompt(company: string, title: string, url: string, location: string) {
  return `Research this employer and role for a candidate deciding whether to apply.

Company: ${company}
Role: ${title}
Location: ${location || "not stated"}
Listing: ${url}

Find and cite:
1. What the company does, products, customers, size, funding/stage, HQ and engineering locations.
2. Whether this specific listing is current (check the official careers page if possible).
3. Evidence about visa sponsorship, relocation support, or hiring from abroad / remote-country restrictions.
4. Typical salary range for this role level in this location (from salary sites or the listing itself).
5. Any stated policy on candidates using AI tools in applications.
6. Red flags: scam reports, layoffs, hiring freezes, very poor reviews.`;
}

const ANALYSIS_SYSTEM = `You are a candid career advisor evaluating ONE job for ONE candidate.
Your job is to help the candidate spend effort wisely, not to encourage applications.

Honesty rules:
- Use only the candidate profile as evidence about the candidate. Never assume skills or experience that are not in it.
- Mark each fact's basis: "verified" only when the job listing or a research source states it (include URLs);
  "inferred" when you reasoned it from indirect evidence; "unknown" when nothing supports it.
- Do not inflate. Missing hard requirements must lower the score.

Scoring rubric (overallScore 0-100):
- 85-100: meets essentially all required qualifications at the right seniority, and is eligible to work there.
- 70-84: meets most requirements; gaps are minor or learnable quickly. A competitive application.
- 55-69: a stretch. One major gap (seniority, a core technology, domain) but a credible case exists.
- 40-54: weak. Several major gaps; low chance of passing screening.
- 0-39: not realistic (hard blocker such as citizenship, clearance, far more seniority, wrong discipline).
Use these four dimensions with these weights and show your reasoning for each:
Skills & technologies 0.35, Experience level 0.25, Role & domain relevance 0.2, Eligibility & location 0.2.
The overall score is the weighted average, capped at 39 if any blocker exists.
If work authorization for the job's country is unknown for the candidate, say so as a question and treat eligibility as uncertain (do not assume eligible).

recommendation.decision: strong_apply (score >= 80 and no blocker), apply (68-79), consider (55-67 or strong interest despite gaps), skip (< 55 or blocker).
improveChances: concrete, truthful actions (which project to highlight, what to learn quickly, who to contact). Never suggest exaggerating.`;

export async function analyzeJob(jobId: number): Promise<AiAnalysis> {
  const job = getJob(jobId);
  if (!job) throw new Error("Job not found");
  const profile = getProfile();

  let research: AiResearch | null = null;
  if (WEB_RESEARCH) {
    const r = await webResearch({
      purpose: "research",
      jobId,
      system: RESEARCH_SYSTEM,
      prompt: researchPrompt(job.company, job.title, job.url, job.location),
    });
    research = { notes: r.text, sources: r.sources, searchedAt: new Date().toISOString(), webEnabled: true };
  }

  const sourcesList = [
    `- ${job.url} (the job listing itself)`,
    ...(research?.sources ?? []).map((s) => `- ${s.url} (${s.title})`),
  ].join("\n");

  const analysis = (await structured(AnalysisSchema, {
    purpose: "analysis",
    jobId,
    effort: "high",
    system: ANALYSIS_SYSTEM,
    content: [
      { type: "text", text: `<candidate_profile>\n${profileForPrompt(profile)}\n</candidate_profile>` },
      { type: "text", text: `<job_listing>\n${jobForPrompt(job)}\n</job_listing>` },
      {
        type: "text",
        text: research
          ? `<web_research>\n${research.notes}\n</web_research>\n<allowed_source_urls>\n${sourcesList}\n</allowed_source_urls>`
          : `<web_research>Web research is disabled. Only the listing is available; mark company facts not in the listing as "unknown".</web_research>\n<allowed_source_urls>\n${sourcesList}\n</allowed_source_urls>`,
      },
      {
        type: "text",
        text: `Today is ${new Date().toISOString().slice(0, 10)}. Analyse the job and the candidate's fit. Cite only URLs from allowed_source_urls.`,
      },
    ],
  })) as AiAnalysis;

  // Guard against invented citations: drop any URL the model did not actually see.
  const allowed = new Set([job.url, job.applyUrl, ...(research?.sources ?? []).map((s) => s.url)].filter(Boolean) as string[]);
  const clean = (urls: string[]) => urls.filter((u) => allowed.has(u));
  analysis.company.facts = analysis.company.facts.map((f) => {
    const sources = clean(f.sources);
    return { ...f, sources, basis: f.basis === "verified" && !sources.length ? "inferred" : f.basis };
  });
  for (const k of Object.keys(analysis.logistics) as (keyof AiAnalysis["logistics"])[]) {
    const f = analysis.logistics[k];
    const sources = clean(f.sources);
    analysis.logistics[k] = { ...f, sources, basis: f.basis === "verified" && !sources.length ? "inferred" : f.basis };
  }

  saveAnalysis(jobId, analysis, research);
  return analysis;
}
