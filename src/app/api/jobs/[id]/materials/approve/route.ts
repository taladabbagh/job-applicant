import { ApiError, body, handle, idFrom } from "@/lib/api";
import { addEvent, getJob, getMaterials, saveMaterials, setStatus } from "@/lib/repo";

export async function POST(req: Request, ctx: RouteContext<"/api/jobs/[id]/materials/approve">) {
  return handle(async () => {
    const id = idFrom((await ctx.params).id);
    const { approved } = await body<{ approved: boolean }>(req);
    const m = getMaterials(id);
    if (!m) throw new ApiError(400, "No materials to approve yet.");
    const saved = saveMaterials(id, { ...m, approved, approvedAt: approved ? new Date().toISOString() : null }, { newVersion: false });
    const job = getJob(id)!;
    if (approved) {
      addEvent(id, "materials", `You approved materials v${m.version}.`);
      if (["approved", "preparing", "ready_for_review"].includes(job.status)) setStatus(id, "awaiting_submission", "Materials approved. Ready for you to submit.", { force: true });
    } else if (job.status === "awaiting_submission") setStatus(id, "ready_for_review", "Materials approval withdrawn.");
    return { materials: saved, job: getJob(id) };
  });
}
