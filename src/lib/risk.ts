import type { RiskFlag } from "./types";

interface RiskInput {
  title: string;
  company: string;
  description: string;
  url: string;
  applyUrl: string | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  postedAt: string | null;
  expiresAt: string | null;
  lastSeenAt: string;
}

const RULES: { code: string; level: RiskFlag["level"]; test: RegExp; message: string }[] = [
  { code: "pay_to_apply", level: "danger", test: /\b(training fee|registration fee|pay (?:for|a) (?:your )?(?:training|equipment|starter kit)|application fee|processing fee|refundable deposit)\b/i, message: "Asks the candidate to pay money, a classic job-scam signal." },
  { code: "crypto_wire", level: "danger", test: /\b(wire transfer|western union|moneygram|gift cards?|send (?:you )?a check|cashier'?s check|bitcoin payment)\b/i, message: "Mentions unusual payment methods (wire, gift cards, checks)." },
  { code: "chat_only", level: "warning", test: /\b(contact|message|text|reach) (?:us|me|the recruiter)? ?(?:on|via) (?:telegram|whatsapp|signal|wechat)\b|\btelegram\b.*\b(interview|hr)\b/i, message: "Asks to move to Telegram/WhatsApp. Legitimate employers rarely run hiring this way." },
  { code: "personal_email", level: "warning", test: /\b[a-z0-9._%+-]+@(gmail|yahoo|hotmail|outlook|proton)\.(com|me)\b/i, message: "Applications go to a free personal email address, not a company domain." },
  { code: "too_good", level: "warning", test: /\b(earn \$?\d{3,}[k]? (?:per|a) (?:day|week)|no experience (?:needed|required).{0,40}\$\d{3,}|unlimited earning|be your own boss|get rich)\b/i, message: "Promises unusually high or effortless earnings." },
  { code: "mlm", level: "warning", test: /\b(multi[- ]level marketing|mlm|recruit (?:your )?(?:friends|others)|commission[- ]only)\b/i, message: "Looks like commission-only or MLM, not an engineering job." },
  { code: "sensitive_data", level: "danger", test: /\b(social security number|ssn|bank account (?:details|number)|passport (?:copy|scan)|credit card)\b.{0,60}\b(before|to apply|with (?:your )?application)\b/i, message: "Requests sensitive personal/financial data up front." },
  { code: "reshipping", level: "danger", test: /\b(reship(?:ping)?|package forwarding|receive packages)\b/i, message: "Reshipping/package-forwarding work is a known scam pattern." },
  { code: "data_annotation", level: "info", test: /\b(ai trainer|data annotation|rate ai responses|evaluate ai (?:model )?(?:responses|outputs)|rlhf contractor)\b/i, message: "Looks like AI data-labelling/rating contract work rather than an engineering position." },
];

export function detectRisks(j: RiskInput): RiskFlag[] {
  const flags: RiskFlag[] = [];
  const text = `${j.title}\n${j.description}`;
  for (const r of RULES) if (r.test.test(text)) flags.push({ code: r.code, level: r.level, message: r.message });

  if (!j.company || /^(confidential|stealth|undisclosed|private company|n\/a|unknown)$/i.test(j.company.trim()))
    flags.push({ code: "anonymous", level: "warning", message: "Company name is hidden. Harder to verify who is hiring." });

  if (j.description.trim().length < 350)
    flags.push({ code: "thin", level: "warning", message: "Very short description. Responsibilities and requirements are unclear." });

  if (/\b(staffing|recruitment agency|on behalf of (?:our|a) client|our client is)\b/i.test(j.description))
    flags.push({ code: "agency", level: "info", message: "Posted by a recruiter/agency on behalf of an unnamed client." });

  const now = Date.now();
  if (j.expiresAt && new Date(j.expiresAt).getTime() < now)
    flags.push({ code: "expired", level: "danger", message: `Listing expired on ${j.expiresAt.slice(0, 10)}.` });
  if (j.postedAt) {
    const days = (now - new Date(j.postedAt).getTime()) / 86_400_000;
    if (days > 60) flags.push({ code: "stale", level: "warning", message: `Posted ${Math.round(days)} days ago. May already be filled.` });
  }
  const seenDays = (now - new Date(j.lastSeenAt).getTime()) / 86_400_000;
  if (seenDays > 7)
    flags.push({ code: "not_seen", level: "warning", message: `Not seen in the source for ${Math.round(seenDays)} days. Possibly closed.` });

  if (j.salaryMax && j.salaryCurrency === "USD" && j.salaryMax > 400_000 && /\b(junior|entry|intern)\b/i.test(j.title))
    flags.push({ code: "salary_outlier", level: "warning", message: "Salary looks unrealistic for the seniority." });

  return flags;
}
