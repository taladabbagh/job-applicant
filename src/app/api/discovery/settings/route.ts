import { body, handle } from "@/lib/api";
import { getDiscoverySettings, saveDiscoverySettings } from "@/lib/discovery";
import type { DiscoverySettings } from "@/lib/types";

export async function GET() {
  return handle(() => getDiscoverySettings());
}

export async function PUT(req: Request) {
  return handle(async () => {
    const s = await body<DiscoverySettings>(req);
    const clean: DiscoverySettings = {
      roleKeywords: (s.roleKeywords ?? []).map((x) => x.trim()).filter(Boolean),
      excludeTitleKeywords: (s.excludeTitleKeywords ?? []).map((x) => x.trim()).filter(Boolean),
      regions: (s.regions ?? []).map((x) => x.trim()).filter(Boolean),
      includeRemote: !!s.includeRemote,
      maxAgeDays: Math.max(0, Math.min(365, Number(s.maxAgeDays) || 0)),
      sources: s.sources ?? {},
      boards: (s.boards ?? [])
        .filter((b) => b.slug && b.name && ["greenhouse", "lever", "ashby", "workable", "smartrecruiters"].includes(b.ats))
        .map((b) => ({ ats: b.ats, slug: b.slug.trim(), name: b.name.trim(), enabled: b.enabled !== false })),
    };
    saveDiscoverySettings(clean);
    return clean;
  });
}
