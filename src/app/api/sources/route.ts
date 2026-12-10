import { handle } from "@/lib/api";
import { fetchBoard } from "@/lib/sources/ats";
import { ADAPTERS, adapterAvailable, getDiscoverySettings, MANUAL_SOURCES } from "@/lib/discovery";
import { getProfile } from "@/lib/repo";
import type { CompanyBoard } from "@/lib/types";

export async function GET() {
  return handle(() => ({
    adapters: ADAPTERS.map((a) => ({
      id: a.id, label: a.label, kind: a.kind, homepage: a.homepage, description: a.description,
      coverage: a.coverage, terms: a.terms ?? null, requiresEnv: a.requiresEnv ?? [], available: adapterAvailable(a),
    })),
    manual: MANUAL_SOURCES,
  }));
}

/** Validate a company board before adding it. */
export async function POST(req: Request) {
  return handle(async () => {
    const board = (await req.json()) as CompanyBoard;
    const settings = { ...getDiscoverySettings(), roleKeywords: [], excludeTitleKeywords: [] };
    const jobs = await fetchBoard({ ...board, enabled: true }, { settings, profile: getProfile(), log: () => undefined });
    return { ok: true, engineeringJobs: jobs.length };
  });
}
