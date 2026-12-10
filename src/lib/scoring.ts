import type { Profile } from "./profile-schema";
import { profileSkillSet } from "./profile-schema";
import { canonicalSkillSet, detectTech, roleCategory } from "./skills";
import { detectRegions, normalize } from "./text";
import type { HeuristicScore } from "./types";

// A deliberately simple, explainable pre-score. It is NOT the AI analysis:
// it only triages hundreds of listings so the expensive, careful analysis is
// spent on the ones that look plausible. Every number comes with its reason.

export const HEURISTIC_VERSION = 4;

interface ScoreInput {
  title: string;
  description: string;
  location: string;
  countries: string[];
  arrangement: string;
}

export function candidateYears(p: Profile, now = new Date()): number {
  // Count professional (non-hackathon / non-bootcamp) months, merging overlaps.
  const ranges = p.experience
    .filter((e) => !/hackathon|bootcamp|course/i.test(e.employmentType))
    .map((e) => {
      const s = parseYm(e.start);
      const en = e.current || !e.end ? now : parseYm(e.end);
      return s && en ? [s.getTime(), en.getTime()] : null;
    })
    .filter((r): r is number[] => !!r)
    .sort((a, b) => a[0] - b[0]);
  let total = 0;
  let curS = -1;
  let curE = -1;
  for (const [s, e] of ranges) {
    if (s > curE) {
      if (curE > curS) total += curE - curS;
      curS = s;
      curE = e;
    } else curE = Math.max(curE, e);
  }
  if (curE > curS) total += curE - curS;
  return Math.round((total / (365.25 * 86_400_000)) * 10) / 10;
}

function parseYm(s: string): Date | null {
  const m = /^(\d{4})-(\d{1,2})/.exec(s.trim());
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, 1);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function detectSeniority(title: string, description: string): HeuristicScore["seniority"] {
  const t = title.toLowerCase();
  if (/\b(intern|internship|werkstudent|working student|trainee)\b/.test(t)) return "intern";
  if (/\b(staff|principal|lead|head of|director|manager|architect|distinguished)\b/.test(t)) return "lead";
  if (/\b(senior|sr\.?|iii|level 3|l3)\b/.test(t)) return "senior";
  if (/\b(junior|jr\.?|entry|graduate|new grad|associate|early career|i\b|level 1)\b/.test(t)) return "junior";
  if (/\b(mid|ii|intermediate)\b/.test(t)) return "mid";
  if (/\b(entry[- ]level|new grads?|recent graduates?|0-2 years)\b/i.test(description)) return "junior";
  return "unknown";
}

export function requiredYears(description: string): number | null {
  const re = /(\d{1,2})\s*(?:\+|plus)?\s*(?:-|–|to)?\s*(?:\d{1,2})?\s*\+?\s*(?:years?|yrs?)(?:['’]s?)?\s+(?:of\s+)?(?:[a-z/+#.\- ]{0,40}?)(?:experience|exp\b|in software|of (?:professional|industry|hands-on))/gi;
  const nums: number[] = [];
  for (const m of description.matchAll(re)) {
    const n = Number(m[1]);
    if (n > 0 && n <= 20) nums.push(n);
  }
  // Use the smallest stated minimum: "3+ years ... 5+ years with X preferred" → 3 is the bar.
  return nums.length ? Math.min(...nums) : null;
}

const RESTRICTION_PATTERNS: { re: RegExp; note: string }[] = [
  { re: /\b(us|u\.s\.|united states) (?:citizens?|persons?) only\b|\bmust be (?:a )?(?:us|u\.s\.) citizen/i, note: "Requires US citizenship." },
  { re: /\bsecurity clearance\b/i, note: "Requires security clearance." },
  { re: /\b(?:must|need to) (?:be|currently be) (?:located|based|residing) in ([A-Z][A-Za-z ,]{2,60})/, note: "Must be located in a specific country: " },
  { re: /\b(?:right|authori[sz]ed|eligible) to work in (?:the )?([A-Z][A-Za-z ]{2,40})/, note: "Needs existing right to work in " },
  { re: /\b(?:no|not able to|unable to|cannot|can't|do not|don't) (?:offer |provide )?(?:visa )?sponsor/i, note: "States it does NOT sponsor visas." },
  { re: /\b(?:visa sponsorship (?:is )?available|we (?:can |will )?sponsor|relocation (?:support|package|assistance))\b/i, note: "Mentions visa sponsorship or relocation support." },
];

function locationAssessment(p: Profile, j: ScoreInput) {
  const notes: string[] = [];
  const prefs = p.preferences.preferredRegions.map((r) => r.toLowerCase());
  const jobRegions = new Set([...j.countries, ...detectRegions(`${j.location}`)]);
  const authorized = new Set(p.workAuthorization.authorizedRegions.map((r) => r.toLowerCase()));

  for (const r of RESTRICTION_PATTERNS) {
    const m = r.re.exec(j.description);
    if (m) notes.push(r.note.endsWith(" ") && m[1] ? `${r.note}${m[1].trim()}.` : r.note);
  }

  let score = 55;
  let reason = "Location is unclear in the listing.";
  const isRemote = j.arrangement === "remote";
  const worldwide = jobRegions.has("Worldwide");
  const inPreferred = [...jobRegions].some((r) => prefs.includes(r.toLowerCase()));
  const usOnly = jobRegions.has("North America") && !inPreferred && !worldwide;

  if (isRemote && worldwide) {
    score = 95;
    reason = "Remote, open worldwide.";
  } else if (isRemote && inPreferred) {
    score = 85;
    reason = `Remote within a preferred region (${[...jobRegions].join(", ")}). Check country eligibility.`;
  } else if (inPreferred) {
    score = p.preferences.openToRelocation ? 75 : 45;
    reason = `${j.arrangement === "unknown" ? "Location" : j.arrangement} in ${[...jobRegions].join(", ")}, one of your preferred regions${p.preferences.openToRelocation ? " (relocation)" : ""}.`;
  } else if (usOnly) {
    score = 15;
    reason = "Appears limited to North America, outside your target regions.";
  } else if (isRemote && jobRegions.size) {
    score = 20;
    reason = `Remote, but restricted to ${[...jobRegions].join(", ")}, outside your target regions.`;
  } else if (isRemote) {
    score = 65;
    reason = "Remote, but the eligible countries are not stated.";
  } else if (jobRegions.size) {
    score = 30;
    reason = `Based in ${[...jobRegions].join(", ")}, outside your preferred regions.`;
  }

  if (notes.some((n) => /citizenship|clearance/.test(n))) {
    score = Math.min(score, 10);
    reason += " Has a citizenship/clearance requirement.";
  }
  if (notes.some((n) => /NOT sponsor/.test(n)) && !authorized.size) {
    score = Math.min(score, 35);
    reason += " Says it does not sponsor visas, and your work authorization is not set in your profile.";
  }
  return { score, reason, notes };
}

export function heuristicScore(p: Profile, j: ScoreInput): HeuristicScore {
  const text = `${j.title}\n${j.description}`;
  const jobTech = detectTech(text);
  const mine = canonicalSkillSet(profileSkillSet(p));
  const matched = jobTech.filter((t) => mine.has(t));
  const missing = jobTech.filter((t) => !mine.has(t));

  // Skills
  let skillScore: number;
  let skillReason: string;
  if (jobTech.length === 0) {
    skillScore = 45;
    skillReason = "The listing names no recognisable technologies, so skill fit cannot be judged.";
  } else {
    const ratio = matched.length / jobTech.length;
    const raw = 25 + ratio * 75;
    // Few detected technologies = weak evidence: pull the score toward neutral (60).
    const evidence = Math.min(1, jobTech.length / 5);
    skillScore = Math.round(60 * (1 - evidence) + raw * evidence);
    skillReason = `${matched.length} of ${jobTech.length} technologies mentioned are in your profile${missing.length ? `; missing: ${missing.slice(0, 6).join(", ")}${missing.length > 6 ? "…" : ""}` : ""}.${evidence < 1 ? " Few technologies named, so this is weak evidence." : ""}`;
  }

  // Role relevance
  const cat = roleCategory(j.title);
  const targets = p.preferences.targetRoles.map((r) => normalize(r));
  const titleN = normalize(j.title);
  const directHit = targets.some((t) => t.split(" ").filter((x) => x.length > 2 && x !== "engineer").some((x) => titleN.includes(x)));
  let roleScore = cat ? (directHit ? 95 : 75) : 20;
  let roleReason = cat ? `${cat} role${directHit ? ", matches your target roles" : ""}.` : "Title does not look like an engineering role you are targeting.";
  if (cat === "AI Engineering" && !/\b(junior|entry|associate|graduate|intern)\b/i.test(j.title)) {
    roleScore = Math.min(roleScore, 70);
    roleReason += " You target entry-level AI roles; this may expect ML depth.";
  }

  // Seniority
  const years = candidateYears(p);
  const req = requiredYears(j.description);
  const seniority = detectSeniority(j.title, j.description);
  let senScore = 80;
  let senReason = `No explicit experience bar found; you have ~${years} years professional experience.`;
  if (req !== null) {
    if (req <= years + 0.5) { senScore = 100; senReason = `Asks for ${req}+ years; you have ~${years}.`; }
    else if (req <= years + 1.5) { senScore = 70; senReason = `Asks for ${req}+ years; you have ~${years}. A stretch but plausible.`; }
    else if (req <= years + 3) { senScore = 35; senReason = `Asks for ${req}+ years; you have ~${years}. A significant gap.`; }
    else { senScore = 10; senReason = `Asks for ${req}+ years; you have ~${years}. Unlikely to pass screening.`; }
  }
  if (seniority === "senior") { senScore = Math.min(senScore, 40); senReason += " Title says Senior."; }
  if (seniority === "lead") { senScore = Math.min(senScore, 15); senReason += " Staff/Lead/Principal level title."; }
  if (seniority === "junior" && req === null) { senScore = 100; senReason = "Junior/associate level, which fits your experience."; }
  if (seniority === "intern") { senScore = 45; senReason = "Internship/working-student role. Below your experience level."; }

  const loc = locationAssessment(p, j);

  const breakdown = [
    { dimension: "Skills", weight: 0.4, score: skillScore, reasoning: skillReason },
    { dimension: "Seniority", weight: 0.25, score: senScore, reasoning: senReason },
    { dimension: "Role fit", weight: 0.2, score: roleScore, reasoning: roleReason },
    { dimension: "Location & eligibility", weight: 0.15, score: loc.score, reasoning: loc.reason },
  ];
  let score = Math.round(breakdown.reduce((s, b) => s + b.score * b.weight, 0));
  // Hard blockers dominate the weighted average.
  if (loc.score <= 10 || senScore <= 15) score = Math.min(score, 35);

  return {
    score,
    breakdown,
    matchedSkills: matched,
    missingSkills: missing,
    requiredYears: req,
    seniority,
    roleCategory: cat,
    locationNotes: loc.notes,
    version: HEURISTIC_VERSION,
  };
}
