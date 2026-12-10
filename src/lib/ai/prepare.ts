import { z } from "zod";
import type { Profile } from "../profile-schema";
import { profileSkillSet } from "../profile-schema";
import { getJob, getMaterials, getProfile, saveMaterials, setStatus, addEvent } from "../repo";
import { canonicalSkillSet, detectTech } from "../skills";
import type { Job, Materials, TailoredCv } from "../types";
import { structured } from "./client";
import { jobForPrompt, profileForPrompt } from "./prompt-context";

const MaterialsSchema = z.object({
  cv: z.object({
    headline: z.string(),
    summary: z.string().describe("3-4 sentences, first person implied, no buzzwords."),
    skills: z.array(z.object({ category: z.string(), items: z.array(z.string()) })),
    experience: z.array(
      z.object({ title: z.string(), company: z.string(), location: z.string(), dates: z.string(), bullets: z.array(z.string()) }),
    ),
    projects: z.array(z.object({ name: z.string(), context: z.string(), bullets: z.array(z.string()), tech: z.array(z.string()) })),
    education: z.array(z.object({ degree: z.string(), institution: z.string(), dates: z.string(), details: z.string() })),
    certifications: z.array(z.string()),
    languages: z.array(z.string()),
    tailoringNotes: z.array(z.string()).describe("What you emphasised or reordered for this job, and why."),
  }),
  coverLetter: z.object({
    recommended: z.boolean(),
    reason: z.string(),
    text: z.string().describe("Plain text, 180-280 words, or empty when not recommended."),
  }),
  answers: z.array(
    z.object({
      question: z.string(),
      answer: z.string(),
      notes: z.string().describe("Why this answer, or what the candidate must check."),
      needsYourInput: z.boolean().describe("True when the profile lacks the facts to answer truthfully."),
    }),
  ),
  salary: z.object({
    currency: z.string(),
    period: z.string(),
    low: z.number().nullable(),
    target: z.number().nullable(),
    high: z.number().nullable(),
    rationale: z.string(),
    basis: z.enum(["verified", "inferred", "unknown"]),
    sources: z.array(z.string()),
  }),
  talkingPoints: z.array(z.string()).describe("3-6 specific stories from the profile to use in interviews for this job."),
});

const SYSTEM = `You prepare job application materials for a real person. They will review and submit everything themselves.

Truthfulness (non-negotiable):
- Every claim must be traceable to the candidate profile. Do not add technologies, employers, titles, dates, metrics, team sizes, user counts or results that are not in it.
- You may rephrase, reorder, merge and shorten profile content, and choose what to emphasise. You may not upgrade it (e.g. "used" → "led", "built" → "architected" unless the profile says so).
- No numbers unless the profile contains them.
- If an application question needs facts the profile lacks (work authorization, notice period, salary, references), write the best partial answer, set needsYourInput=true and say exactly what is missing.

Writing:
- ATS-friendly CV: standard section names, plain text bullets, keywords from the job only where the profile genuinely supports them.
- Bullets start with a concrete verb, describe what was built and with what, 1-2 lines each. Keep 3-6 bullets for the most relevant role, fewer for others.
- Sound like a specific person, not a template. Avoid: "passionate", "excited to apply", "leverage", "synergy", "fast-paced", "dynamic", "results-driven", "proven track record", "delve", "tapestry", "I am writing to express", em-dash chains, and rhetorical triplets.
- Cover letter: only when useful (employer asks for one, career change, relocation, or a strong specific reason). Address the company's actual product. Short paragraphs.
- Respect the employer's AI policy. If they restrict AI-generated application content, say so in coverLetter.reason and keep drafts minimal so the candidate writes in their own words.

Salary: base the suggestion on the listing's range or the research provided. If neither exists, give null numbers with basis "unknown" and explain what to research.`;

export async function prepareMaterials(jobId: number, opts: { questions?: string[]; instructions?: string } = {}): Promise<Materials> {
  const job = getJob(jobId);
  if (!job) throw new Error("Job not found");
  const profile = getProfile();

  if (job.status === "approved" || job.status === "analyzed" || job.status === "discovered") {
    try {
      setStatus(jobId, "preparing", "Drafting tailored application materials.", { force: job.status !== "approved" });
    } catch {
      /* status is informational here */
    }
  }

  const previous = getMaterials(jobId);
  const questions = [
    ...(opts.questions ?? []),
    ...(previous?.answers.map((a) => a.question) ?? []),
  ].filter((q, i, a) => q.trim() && a.indexOf(q) === i);

  const analysisBlock = job.analysis
    ? `<prior_analysis>\nScore ${job.analysis.match.overallScore}. Strengths: ${job.analysis.match.strengths.map((s) => s.point).join("; ")}.\nGaps: ${job.analysis.match.gaps.map((g) => g.point).join("; ")}.\nApplication requirements: ${job.analysis.applicationRequirements.join("; ")}.\nEmployer AI policy: ${job.analysis.aiPolicy.details}\nSalary facts: ${job.analysis.logistics.salary.value} (${job.analysis.logistics.salary.basis}; ${job.analysis.logistics.salary.sources.join(", ")})\n</prior_analysis>`
    : "<prior_analysis>None. Infer requirements from the listing.</prior_analysis>";
  const research = job.research ? `<research_notes>\n${job.research.notes.slice(0, 8000)}\n</research_notes>` : "";

  try {
    const out = await structured(MaterialsSchema, {
      purpose: "materials",
      jobId,
      effort: "high",
      system: SYSTEM,
      content: [
        { type: "text", text: `<candidate_profile>\n${profileForPrompt(profile)}\n</candidate_profile>` },
        { type: "text", text: `<job_listing>\n${jobForPrompt(job)}\n</job_listing>\n${analysisBlock}\n${research}` },
        {
          type: "text",
          text: [
            "Prepare: tailored CV, cover letter decision (+ text if recommended), salary suggestion, talking points,",
            questions.length
              ? `and answers to these application questions:\n${questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}`
              : "and answers to the 4-6 questions this kind of application most likely asks (e.g. why this company, relevant project, work authorization, notice period, salary expectation).",
            profile.standardAnswers.length
              ? `\nThe candidate's own approved answers (reuse their wording where relevant):\n${profile.standardAnswers.map((a) => `Q: ${a.question}\nA: ${a.answer}`).join("\n\n")}`
              : "",
            opts.instructions ? `\nExtra instructions from the candidate: ${opts.instructions}` : "",
          ].join("\n"),
        },
      ],
    });

    const materials: Omit<Materials, "version"> = {
      jobId,
      createdAt: "",
      updatedAt: "",
      generatedBy: "ai",
      cv: out.cv,
      coverLetter: out.coverLetter,
      answers: out.answers,
      salary: out.salary,
      talkingPoints: out.talkingPoints,
      integrityWarnings: integrityCheck(out.cv, out.coverLetter.text, profile, job),
      approved: false,
      approvedAt: null,
    };
    const saved = saveMaterials(jobId, materials, { newVersion: true });
    const current = getJob(jobId);
    if (current && (current.status === "preparing" || current.status === "approved")) setStatus(jobId, "ready_for_review", "Drafts ready for your review.", { force: true });
    else addEvent(jobId, "materials", `New draft version ${saved.version} generated.`);
    return saved;
  } catch (e) {
    const current = getJob(jobId);
    if (current?.status === "preparing") setStatus(jobId, "approved", "Draft generation failed; back to Approved.", { force: true });
    throw e;
  }
}

/**
 * Deterministic check that generated text doesn't claim things outside the
 * profile: unknown technologies, numbers, or employers.
 */
export function integrityCheck(cv: TailoredCv, letter: string, profile: Profile, job: Job): string[] {
  const warnings: string[] = [];
  const mine = canonicalSkillSet(profileSkillSet(profile));
  const profileText = JSON.stringify(profile).toLowerCase();
  const cvText = [
    cv.summary,
    ...cv.skills.flatMap((s) => s.items),
    ...cv.experience.flatMap((e) => e.bullets),
    ...cv.projects.flatMap((p) => [...p.bullets, ...p.tech]),
  ].join("\n");

  const claimed = detectTech(`${cvText}\n${letter}`).filter((t) => !mine.has(t));
  if (claimed.length) warnings.push(`Mentions technologies not in your profile: ${claimed.join(", ")}. Remove them unless you really have this experience (then add it to your profile).`);

  const numbers = new Set((`${cvText}\n${letter}`.match(/\b\d+(?:[.,]\d+)?\s?(?:%|\+|k\b|x\b)?/gi) ?? []).map((n) => n.trim()));
  const unsupported = [...numbers].filter((n) => !/^(19|20)\d{2}$/.test(n) && !profileText.includes(n.replace(/[%+kx]$/i, "").toLowerCase()));
  if (unsupported.length) warnings.push(`Contains numbers not found in your profile: ${unsupported.slice(0, 8).join(", ")}. Verify each one is true.`);

  const companies = new Set(profile.experience.map((e) => e.company.toLowerCase()));
  for (const e of cv.experience) {
    const c = e.company.toLowerCase();
    if (![...companies].some((x) => x.includes(c) || c.includes(x))) warnings.push(`Experience entry "${e.title} @ ${e.company}" does not match any employer in your profile.`);
  }

  const aiPolicy = (job.meta?.aiPolicy as { disclaimer?: string } | undefined)?.disclaimer ?? (job.analysis?.aiPolicy.mentioned ? job.analysis.aiPolicy.details : "");
  if (aiPolicy) warnings.push(`Employer AI policy, read before using these drafts: ${aiPolicy.slice(0, 400)}`);
  return warnings;
}
