import { isEngineeringTitle } from "../skills";
import { detectRegions, normalize } from "../text";
import type { DiscoverySettings } from "../types";
import type { NormalizedPosting } from "../repo";

/** Title relevance: must look like engineering AND match one of your role keywords. */
export function titleMatches(title: string, s: DiscoverySettings): boolean {
  const t = ` ${normalize(title)} `;
  if (s.excludeTitleKeywords.some((k) => k.trim() && t.includes(` ${normalize(k)} `))) return false;
  if (!isEngineeringTitle(title)) return false;
  if (!s.roleKeywords.length) return true;
  return s.roleKeywords.some((k) => {
    const words = normalize(k).split(" ").filter(Boolean);
    return words.length > 0 && words.every((w) => t.includes(` ${w} `) || t.includes(` ${w}s `));
  });
}

/** Location relevance: remote (if wanted), a preferred region, or unknown (kept for you to judge). */
export function locationMatches(p: Pick<NormalizedPosting, "location" | "arrangement" | "countries" | "description">, s: DiscoverySettings): boolean {
  if (!s.regions.length) return true;
  const regions = new Set([...p.countries, ...detectRegions(p.location)]);
  const wanted = s.regions.map((r) => r.toLowerCase());
  if ([...regions].some((r) => wanted.includes(r.toLowerCase()))) return true;
  if (p.arrangement === "remote" && s.includeRemote) {
    // Remote but explicitly restricted to a non-target region (e.g. "Remote - US only")
    const onlyElsewhere = regions.size > 0 && ![...regions].some((r) => wanted.includes(r.toLowerCase()) || r === "Worldwide");
    return !onlyElsewhere;
  }
  return regions.size === 0 && !p.location.trim();
}

export function isFresh(postedAt: string | null, s: DiscoverySettings): boolean {
  if (!postedAt || !s.maxAgeDays) return true;
  return Date.now() - new Date(postedAt).getTime() <= s.maxAgeDays * 86_400_000;
}

export function keep(p: NormalizedPosting, s: DiscoverySettings): boolean {
  return titleMatches(p.title, s) && locationMatches(p, s) && isFresh(p.postedAt, s);
}
