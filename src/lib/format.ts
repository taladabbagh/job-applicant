import type { JobSummary, Tone } from "./types";

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "—";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 0) {
    const d = Math.ceil(-s / 86400);
    return d <= 1 ? "tomorrow" : `in ${d}d`;
  }
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  const d = Math.floor(s / 86400);
  if (d < 30) return `${d}d ago`;
  if (d < 365) return `${Math.floor(d / 30)}mo ago`;
  return `${Math.floor(d / 365)}y ago`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

const compact = (n: number) => (n >= 1000 ? `${Math.round(n / 100) / 10}k`.replace(".0k", "k") : String(Math.round(n)));

export function formatSalary(j: Pick<JobSummary, "salaryMin" | "salaryMax" | "salaryCurrency" | "salaryPeriod" | "salaryText">): string | null {
  if (j.salaryMin || j.salaryMax) {
    const cur = j.salaryCurrency ? `${j.salaryCurrency} ` : "";
    const range = j.salaryMin && j.salaryMax && j.salaryMin !== j.salaryMax ? `${compact(j.salaryMin)}–${compact(j.salaryMax)}` : compact((j.salaryMin || j.salaryMax)!);
    const per = j.salaryPeriod ? ` / ${j.salaryPeriod.replace(/^(yearly|annual|year|YEAR)$/i, "yr").replace(/^(monthly|month)$/i, "mo").replace(/^(hourly|hour)$/i, "hr")}` : "";
    return `${cur}${range}${per}`;
  }
  return j.salaryText || null;
}

export function scoreTone(score: number | null | undefined): Tone {
  if (score == null) return "muted";
  if (score >= 80) return "success";
  if (score >= 65) return "accent";
  if (score >= 50) return "warning";
  return "danger";
}

export const SOURCE_LABELS: Record<string, string> = {
  greenhouse: "Greenhouse",
  lever: "Lever",
  ashby: "Ashby",
  workable: "Workable",
  smartrecruiters: "SmartRecruiters",
  remotive: "Remotive",
  arbeitnow: "Arbeitnow",
  himalayas: "Himalayas",
  jobicy: "Jobicy",
  remoteok: "Remote OK",
  "hn-whoishiring": "HN Hiring",
  adzuna: "Adzuna",
  jsearch: "Google Jobs",
  linkedin: "LinkedIn",
  wellfound: "Wellfound",
  indeed: "Indeed",
  glassdoor: "Glassdoor",
  bayt: "Bayt",
  manual: "Manual",
};

export const sourceLabel = (s: string) => SOURCE_LABELS[s] ?? s;

export const DECISION_META = {
  strong_apply: { label: "Strong apply", tone: "success" as Tone },
  apply: { label: "Apply", tone: "accent" as Tone },
  consider: { label: "Consider", tone: "warning" as Tone },
  skip: { label: "Skip", tone: "danger" as Tone },
};
