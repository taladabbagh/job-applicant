// Shared domain types. Imported by both server (route handlers) and client UI,
// so keep this file free of Node-only imports.

export const JOB_STATUSES = [
  "discovered",
  "analyzed",
  "approved",
  "preparing",
  "ready_for_review",
  "awaiting_submission",
  "submitted",
  "interview",
  "offer",
  "rejected",
  "dismissed",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const STATUS_META: Record<
  JobStatus,
  { label: string; short: string; tone: Tone; description: string }
> = {
  discovered: { label: "Discovered", short: "New", tone: "neutral", description: "Found by discovery, not yet analysed by AI." },
  analyzed: { label: "Analyzed", short: "Analyzed", tone: "info", description: "AI analysis done. Your call: approve or dismiss." },
  approved: { label: "Approved", short: "Approved", tone: "accent", description: "You decided to pursue it. Materials not generated yet." },
  preparing: { label: "Preparing", short: "Preparing", tone: "accent", description: "Tailored CV, letter and answers are being drafted." },
  ready_for_review: { label: "Ready for Review", short: "Review", tone: "warning", description: "Drafts are ready. Review and edit them." },
  awaiting_submission: { label: "Awaiting My Submission", short: "To submit", tone: "warning", description: "Approved materials. Submit it yourself on the employer's site." },
  submitted: { label: "Submitted by Me", short: "Submitted", tone: "success", description: "You submitted the application." },
  interview: { label: "Interview", short: "Interview", tone: "success", description: "Interview process in progress." },
  offer: { label: "Offer", short: "Offer", tone: "success", description: "You received an offer." },
  rejected: { label: "Rejected", short: "Rejected", tone: "danger", description: "Closed: not moving forward." },
  dismissed: { label: "Dismissed", short: "Dismissed", tone: "muted", description: "You decided not to pursue this job." },
};

/** Ordered pipeline stages (dismissed is a side exit, not a stage). */
export const PIPELINE: JobStatus[] = [
  "discovered",
  "analyzed",
  "approved",
  "preparing",
  "ready_for_review",
  "awaiting_submission",
  "submitted",
  "interview",
  "offer",
  "rejected",
];

export type Tone = "neutral" | "info" | "accent" | "warning" | "success" | "danger" | "muted";

export type WorkArrangement = "remote" | "hybrid" | "onsite" | "unknown";

export interface SourceLink {
  label: string;
  url: string;
  kind: "listing" | "apply" | "company" | "research" | "board";
}

export interface RiskFlag {
  level: "info" | "warning" | "danger";
  code: string;
  message: string;
}

/** Transparent rule-based pre-score. Clearly labelled as NOT AI analysis. */
export interface HeuristicScore {
  score: number; // 0-100
  breakdown: { dimension: string; score: number; weight: number; reasoning: string }[];
  matchedSkills: string[];
  missingSkills: string[];
  requiredYears: number | null;
  seniority: "intern" | "junior" | "mid" | "senior" | "lead" | "unknown";
  roleCategory: string | null;
  locationNotes: string[];
  version: number;
}

export type Basis = "verified" | "inferred" | "unknown";

export interface Fact {
  value: string;
  basis: Basis;
  sources: string[];
}

export interface RequirementCheck {
  item: string;
  candidateMeets: "yes" | "partial" | "no" | "unclear";
  evidence: string;
}

export interface AiAnalysis {
  company: {
    summary: string;
    industry: string;
    sizeAndStage: string;
    facts: { statement: string; basis: Basis; sources: string[] }[];
  };
  role: {
    summary: string;
    responsibilities: string[];
    seniority: string;
    teamContext: string;
  };
  requirements: { required: RequirementCheck[]; preferred: RequirementCheck[] };
  technologies: string[];
  logistics: {
    location: Fact;
    workArrangement: Fact;
    salary: Fact;
    employmentType: Fact;
    visaSponsorship: Fact;
    workAuthorization: Fact;
    relocationSupport: Fact;
  };
  applicationRequirements: string[];
  match: {
    overallScore: number;
    confidence: "low" | "medium" | "high";
    scoreBreakdown: { dimension: string; score: number; weight: number; reasoning: string }[];
    strengths: { point: string; evidence: string }[];
    gaps: { point: string; severity: "blocker" | "major" | "minor"; mitigation: string }[];
    relevantExperience: { item: string; why: string }[];
    weaknesses: string[];
  };
  recommendation: {
    decision: "strong_apply" | "apply" | "consider" | "skip";
    reasoning: string;
    improveChances: string[];
  };
  legitimacy: { assessment: "looks_legitimate" | "some_concerns" | "suspicious"; signals: string[] };
  aiPolicy: { mentioned: boolean; details: string };
  questionsForCandidate: string[];
}

export interface ResearchSource {
  url: string;
  title: string;
  citedText?: string;
}

export interface AiResearch {
  notes: string;
  sources: ResearchSource[];
  searchedAt: string;
  webEnabled: boolean;
}

export interface Job {
  id: number;
  fingerprint: string;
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
  discoveredAt: string;
  lastSeenAt: string;
  status: JobStatus;
  starred: boolean;
  notes: string;
  followUpAt: string | null;
  submittedAt: string | null;
  heuristic: HeuristicScore | null;
  analysis: AiAnalysis | null;
  analyzedAt: string | null;
  research: AiResearch | null;
  riskFlags: RiskFlag[];
  links: SourceLink[];
  meta: Record<string, unknown>;
  duplicateOf: number | null;
}

export type JobSummary = Omit<Job, "description" | "analysis" | "research"> & {
  aiScore: number | null;
  aiDecision: AiAnalysis["recommendation"]["decision"] | null;
  hasMaterials: boolean;
};

export interface JobEvent {
  id: number;
  jobId: number;
  at: string;
  type: string;
  message: string;
}

// ── Application materials ─────────────────────────────────────

export interface TailoredCv {
  headline: string;
  summary: string;
  skills: { category: string; items: string[] }[];
  experience: { title: string; company: string; location: string; dates: string; bullets: string[] }[];
  projects: { name: string; context: string; bullets: string[]; tech: string[] }[];
  education: { degree: string; institution: string; dates: string; details: string }[];
  certifications: string[];
  languages: string[];
  tailoringNotes: string[];
}

export interface ApplicationAnswer {
  question: string;
  answer: string;
  notes: string;
  needsYourInput: boolean;
}

export interface SalarySuggestion {
  currency: string;
  period: string;
  low: number | null;
  target: number | null;
  high: number | null;
  rationale: string;
  basis: Basis;
  sources: string[];
}

export interface Materials {
  jobId: number;
  version: number;
  createdAt: string;
  updatedAt: string;
  generatedBy: "ai" | "manual";
  cv: TailoredCv;
  coverLetter: { recommended: boolean; reason: string; text: string };
  answers: ApplicationAnswer[];
  salary: SalarySuggestion | null;
  talkingPoints: string[];
  integrityWarnings: string[];
  approved: boolean;
  approvedAt: string | null;
}

// ── Discovery ────────────────────────────────────────────────

export interface CompanyBoard {
  ats: "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters";
  slug: string;
  name: string;
  enabled: boolean;
}

export interface DiscoverySettings {
  roleKeywords: string[];
  excludeTitleKeywords: string[];
  regions: string[];
  includeRemote: boolean;
  maxAgeDays: number;
  sources: Record<string, boolean>;
  boards: CompanyBoard[];
}

export interface SourceRunResult {
  source: string;
  fetched: number;
  kept: number;
  created: number;
  updated: number;
  error: string | null;
  ms: number;
}

export interface DiscoveryRun {
  id: number;
  startedAt: string;
  finishedAt: string | null;
  status: "running" | "done" | "failed";
  results: SourceRunResult[];
  created: number;
  updated: number;
}

export interface AppStatus {
  aiConfigured: boolean;
  aiModel: string;
  webResearch: boolean;
  adzuna: boolean;
  jsearch: boolean;
  browserChannel: string;
}
