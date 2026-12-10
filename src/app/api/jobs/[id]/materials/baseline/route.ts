import { ApiError, handle, idFrom } from "@/lib/api";
import { baseMaterialsFromProfile } from "@/lib/documents";
import { getJob, getProfile, saveMaterials, setStatus } from "@/lib/repo";

/** Start from your untailored profile, no AI involved. */
export async function POST(_req: Request, ctx: RouteContext<"/api/jobs/[id]/materials/baseline">) {
  return handle(async () => {
    const id = idFrom((await ctx.params).id);
    const job = getJob(id);
    if (!job) throw new ApiError(404, "Job not found");
    const materials = saveMaterials(id, baseMaterialsFromProfile(getProfile(), id), { newVersion: true });
    if (["discovered", "analyzed", "approved", "preparing"].includes(job.status)) setStatus(id, "ready_for_review", "Baseline materials created from your profile.", { force: true });
    return { materials };
  });
}
