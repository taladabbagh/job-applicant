import { aiConfigured } from "@/lib/ai/client";
import { prepareMaterials, integrityCheck } from "@/lib/ai/prepare";
import { ApiError, body, handle, idFrom } from "@/lib/api";
import { getJob, getMaterials, getProfile, saveMaterials } from "@/lib/repo";
import type { Materials } from "@/lib/types";

/** Generate a new AI draft version. */
export async function POST(req: Request, ctx: RouteContext<"/api/jobs/[id]/materials">) {
  return handle(async () => {
    const id = idFrom((await ctx.params).id);
    if (!aiConfigured()) throw new ApiError(400, "Drafting needs AI (ANTHROPIC_API_KEY). Use “Start from my profile” to build a baseline CV by hand.");
    const b = await body<{ questions?: string[]; instructions?: string }>(req).catch(() => ({}) as { questions?: string[]; instructions?: string });
    return { materials: await prepareMaterials(id, b) };
  });
}

/** Save your edits to the latest version. Editing un-approves it. */
export async function PUT(req: Request, ctx: RouteContext<"/api/jobs/[id]/materials">) {
  return handle(async () => {
    const id = idFrom((await ctx.params).id);
    const job = getJob(id);
    if (!job) throw new ApiError(404, "Job not found");
    const m = await body<Materials>(req);
    const prev = getMaterials(id);
    const integrityWarnings = integrityCheck(m.cv, m.coverLetter.text, getProfile(), job);
    const saved = saveMaterials(id, { ...m, jobId: id, generatedBy: prev?.generatedBy ?? "manual", integrityWarnings, approved: false, approvedAt: null }, { newVersion: false });
    return { materials: saved };
  });
}
