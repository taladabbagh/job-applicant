import type { WorkArrangement } from "./types";

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", bull: "•", middot: "·",
  eacute: "é", egrave: "è", uuml: "ü", ouml: "ö", auml: "ä", szlig: "ß", copy: "©", reg: "®", trade: "™",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Converts job-board HTML into readable plain text with paragraphs and bullets preserved. */
export function htmlToText(input: string | null | undefined): string {
  if (!input) return "";
  let html = input;
  // Some APIs (Greenhouse, Arbeitnow) double-encode the HTML.
  if (/&lt;\/?[a-z]/i.test(html) && !/<\/?[a-z][^>]*>/i.test(html)) html = decodeEntities(html);
  html = html
    .replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<p[^>]*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<\/(p|div|h[1-6]|ul|ol|li|section|article|tr|table|blockquote)>/gi, "\n")
    .replace(/<h[1-6][^>]*>/gi, "\n\n")
    .replace(/<[^>]+>/g, "");
  return decodeEntities(html)
    .replace(/ /g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\((m\/w\/d|w\/m\/d|m\/f\/d|f\/m\/d|all genders|h\/f|f\/h)\)/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const COMPANY_SUFFIX = /\b(inc|llc|ltd|limited|gmbh|ag|bv|b v|sa|sas|plc|corp|corporation|co|company|group|technologies|technology|labs)\b/g;

export function normalizeCompany(s: string): string {
  return normalize(s).replace(COMPANY_SUFFIX, "").replace(/\s+/g, " ").trim();
}

/**
 * Cross-source duplicate key: same company + same normalised title + coarse location.
 * The same role posted on Greenhouse and re-listed on an aggregator collapses to one job.
 */
export function fingerprint(company: string, title: string, location: string): string {
  const loc = normalize(location).split(" ").slice(0, 2).join(" ");
  const t = normalize(title)
    .replace(/\b(remote|hybrid|onsite|on site|full time|fulltime)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return `${normalizeCompany(company)}|${t}|${loc}`;
}

export function detectArrangement(...texts: (string | null | undefined)[]): WorkArrangement {
  const s = texts.filter(Boolean).join(" ").toLowerCase();
  if (/\bhybrid\b/.test(s)) return "hybrid";
  if (/\b(fully remote|remote[- ]first|100% remote|work from anywhere|remote)\b/.test(s)) return "remote";
  if (/\b(on[- ]?site|in[- ]office|office[- ]based)\b/.test(s)) return "onsite";
  return "unknown";
}

// Region vocabulary used for filtering and eligibility hints.
export const REGION_ALIASES: Record<string, string[]> = {
  Europe: [
    "europe", "european union", "eu", "emea", "eea", "germany", "berlin", "munich", "hamburg", "frankfurt",
    "netherlands", "amsterdam", "rotterdam", "france", "paris", "spain", "madrid", "barcelona", "portugal",
    "lisbon", "porto", "ireland", "dublin", "united kingdom", "uk", "london", "manchester", "edinburgh",
    "belgium", "brussels", "austria", "vienna", "switzerland", "zurich", "geneva", "sweden", "stockholm",
    "denmark", "copenhagen", "norway", "oslo", "finland", "helsinki", "poland", "warsaw", "krakow", "czech",
    "prague", "italy", "milan", "rome", "greece", "athens", "romania", "bucharest", "estonia", "tallinn",
    "lithuania", "vilnius", "latvia", "riga", "hungary", "budapest", "cyprus", "limassol", "malta",
    "luxembourg", "croatia", "slovenia", "bulgaria", "sofia", "serbia", "belgrade",
  ],
  "United Arab Emirates": ["united arab emirates", "uae", "dubai", "abu dhabi", "sharjah"],
  "Middle East": ["saudi", "saudi arabia", "riyadh", "jeddah", "qatar", "doha", "bahrain", "kuwait", "oman", "jordan", "amman", "iraq", "lebanon", "beirut", "egypt", "cairo"],
  "Latin America": ["latam", "latin america", "argentina", "brazil", "mexico", "colombia", "chile", "peru", "uruguay", "costa rica", "buenos aires", "sao paulo"],
  "Asia Pacific": ["apac", "asia", "india", "bangalore", "bengaluru", "japan", "tokyo", "singapore", "philippines", "vietnam", "thailand", "australia", "sydney", "new zealand", "indonesia", "malaysia", "korea", "pakistan", "bangladesh", "china", "taiwan", "hong kong"],
  Africa: ["africa", "nigeria", "lagos", "kenya", "nairobi", "south africa", "morocco", "ghana", "tunisia"],
  Israel: ["israel", "tel aviv", "jerusalem", "haifa", "herzliya", "petah tikva", "ramat gan", "beer sheva"],
  Turkey: ["turkey", "turkiye", "istanbul", "ankara", "izmir"],
  "North America": ["united states", "usa", "us", "canada", "toronto", "vancouver", "new york", "san francisco", "seattle", "austin", "boston", "chicago"],
  Worldwide: ["worldwide", "anywhere", "global", "work from anywhere"],
};

export function detectRegions(text: string): string[] {
  const s = ` ${normalize(text)} `;
  const out: string[] = [];
  for (const [region, aliases] of Object.entries(REGION_ALIASES)) {
    if (aliases.some((a) => s.includes(` ${a} `))) out.push(region);
  }
  return out;
}

export function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}

export function safeUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const url = new URL(u);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function toIso(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") {
    const ms = v < 1e12 ? v * 1000 : v;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
