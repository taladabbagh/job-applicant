import { z } from "zod";

// The profile is the single source of truth for everything the assistant
// writes about you. Nothing outside it may be claimed in generated material.

const str = z.string().default("");
const strList = z.array(z.string()).default([]);

export const ExperienceSchema = z.object({
  id: z.string(),
  title: str,
  company: str,
  location: str,
  start: str, // "2025-08" or free text
  end: str, // "" when current
  current: z.boolean().default(false),
  employmentType: str, // full-time, contract, hackathon, bootcamp…
  highlights: strList,
  tech: strList,
});

export const ProjectSchema = z.object({
  id: z.string(),
  name: str,
  context: str, // where/why it was built
  description: str,
  url: str,
  tech: strList,
  highlights: strList,
});

export const EducationSchema = z.object({
  id: z.string(),
  institution: str,
  degree: str,
  field: str,
  start: str,
  end: str,
  details: str,
});

export const CertificationSchema = z.object({
  id: z.string(),
  name: str,
  issuer: str,
  date: str,
  details: str,
});

export const ProfileSchema = z.object({
  basics: z.object({
    fullName: str,
    headline: str,
    email: str,
    phone: str,
    location: str,
    links: z.array(z.object({ label: z.string(), url: z.string() })).default([]),
    summary: str,
  }),
  workAuthorization: z.object({
    citizenships: strList,
    authorizedRegions: strList, // where you can already work without sponsorship
    needsSponsorshipFor: strList,
    notes: str,
  }),
  preferences: z.object({
    targetRoles: strList,
    seniority: strList,
    preferredRegions: strList,
    remoteOk: z.boolean().default(true),
    openToRelocation: z.boolean().default(true),
    relocationNotes: str,
    salaryExpectation: str,
    noticePeriod: str,
    earliestStart: str,
    dealBreakers: strList,
    interests: strList,
  }),
  skills: z.array(z.object({ category: z.string(), items: strList })).default([]),
  experience: z.array(ExperienceSchema).default([]),
  projects: z.array(ProjectSchema).default([]),
  education: z.array(EducationSchema).default([]),
  certifications: z.array(CertificationSchema).default([]),
  languages: z.array(z.object({ name: z.string(), level: z.string() })).default([]),
  achievements: strList,
  writingStyle: z.object({
    sample: str, // a paragraph you wrote yourself, used to match tone
    guidance: str, // e.g. "direct, no buzzwords, British spelling"
  }),
  standardAnswers: z
    .array(z.object({ id: z.string(), question: z.string(), answer: z.string() }))
    .default([]),
});

export type Profile = z.infer<typeof ProfileSchema>;
export type Experience = z.infer<typeof ExperienceSchema>;
export type Project = z.infer<typeof ProjectSchema>;

export const EMPTY_PROFILE: Profile = ProfileSchema.parse({
  basics: {},
  workAuthorization: {},
  preferences: {},
  writingStyle: {},
});

export function newId(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export interface MissingInfo {
  key: string;
  section: string;
  question: string;
  why: string;
  severity: "important" | "helpful";
}

/** Questions the assistant cannot answer from the CV and must ask you about. */
export function findMissingInfo(p: Profile): MissingInfo[] {
  const out: MissingInfo[] = [];
  const add = (m: MissingInfo) => out.push(m);

  if (!p.workAuthorization.citizenships.length)
    add({
      key: "citizenship",
      section: "Work authorization",
      question: "Which citizenship(s)/passport(s) do you hold?",
      why: "Decides where you can work without a visa (EU, UAE, Israel…) and which jobs are realistic.",
      severity: "important",
    });
  if (!p.workAuthorization.authorizedRegions.length && !p.workAuthorization.notes)
    add({
      key: "authorized",
      section: "Work authorization",
      question: "Where are you already authorized to work without sponsorship?",
      why: "Many listings say 'must be authorized to work in X'. Without this, eligibility can only be guessed.",
      severity: "important",
    });
  if (!p.preferences.salaryExpectation)
    add({
      key: "salary",
      section: "Preferences",
      question: "What is your minimum acceptable salary (and currency) for remote and relocation roles?",
      why: "Lets the assistant flag under-paying roles and anchor salary answers in forms.",
      severity: "important",
    });
  if (!p.preferences.noticePeriod)
    add({
      key: "notice",
      section: "Preferences",
      question: "What is your notice period / earliest start date?",
      why: "Asked in almost every application form.",
      severity: "helpful",
    });
  if (!p.preferences.relocationNotes && p.preferences.openToRelocation)
    add({
      key: "relocation",
      section: "Preferences",
      question: "Which countries/cities would you relocate to, and do you need relocation support?",
      why: "Separates 'would love to' from 'would consider' destinations when ranking jobs.",
      severity: "helpful",
    });
  const unlinked = p.projects.filter((x) => !x.url && x.name).map((x) => x.name);
  if (p.projects.length && unlinked.length === p.projects.length)
    add({
      key: "project_links",
      section: "Projects",
      question: `Do you have public links (GitHub repos, demos) for ${unlinked.slice(0, 3).join(", ")}?`,
      why: "Concrete links make project claims verifiable to recruiters, especially for entry-level AI roles.",
      severity: "helpful",
    });
  const bulletsWithNumbers = p.experience
    .flatMap((e) => e.highlights)
    .filter((h) => /\d/.test(h)).length;
  if (bulletsWithNumbers < 2)
    add({
      key: "metrics",
      section: "Experience",
      question:
        "Can you share real, measurable outcomes (e.g. number of tenants, users, orders processed, latency or time saved)?",
      why: "Tailored CVs only use numbers you provide. The assistant will never invent metrics.",
      severity: "helpful",
    });
  if (!p.writingStyle.sample)
    add({
      key: "writing",
      section: "Writing style",
      question: "Paste a short paragraph you wrote yourself (a cover letter or LinkedIn About).",
      why: "Lets drafts match your voice instead of sounding generic.",
      severity: "helpful",
    });
  if (!p.basics.summary)
    add({
      key: "summary",
      section: "Basics",
      question: "In 2–3 sentences, how would you describe yourself professionally?",
      why: "Used as the base for tailored CV summaries.",
      severity: "helpful",
    });
  return out;
}

export function profileCompleteness(p: Profile): number {
  const checks = [
    !!p.basics.fullName,
    !!p.basics.email,
    !!p.basics.headline,
    !!p.basics.summary,
    p.skills.length > 0,
    p.experience.length > 0,
    p.education.length > 0,
    p.languages.length > 0,
    p.workAuthorization.citizenships.length > 0,
    p.workAuthorization.authorizedRegions.length > 0 || !!p.workAuthorization.notes,
    p.preferences.targetRoles.length > 0,
    p.preferences.preferredRegions.length > 0,
    !!p.preferences.salaryExpectation,
    !!p.preferences.noticePeriod,
    p.projects.length > 0,
    !!p.writingStyle.sample,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

/** Flattened, lower-cased set of every skill/technology claimed anywhere in the profile. */
export function profileSkillSet(p: Profile): Set<string> {
  const s = new Set<string>();
  for (const g of p.skills) for (const i of g.items) s.add(i.toLowerCase().trim());
  for (const e of p.experience) for (const t of e.tech) s.add(t.toLowerCase().trim());
  for (const pr of p.projects) for (const t of pr.tech) s.add(t.toLowerCase().trim());
  return s;
}
