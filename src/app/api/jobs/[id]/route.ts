import { body, handle, idFrom } from "@/lib/api";
import { allowedTransitions, deleteJob, findApplicationConflicts, getJob, getMaterials, listEvents, listMaterialVersions, updateJobFields } from "@/lib/repo";
import { safeUrl } from "@/lib/text";

export async function GET(_req: Request, ctx: RouteContext<"/api/jobs/[id]">) {
  return handle(async () => {
    const id = idFrom((await ctx.params).id);
    const job = getJob(id);
    if (!job) throw Object.assign(new Error("Job not found"), { status: 404 });
    return {
      job,
      events: listEvents(id),
      materials: getMaterials(id),
      versions: listMaterialVersions(id),
      conflicts: findApplicationConflicts(id),
      transitions: allowedTransitions(job.status),
    };
  });
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/jobs/[id]">) {
  return handle(async () => {
    const id = idFrom((await ctx.params).id);
    const b = await body<{ notes?: string; starred?: boolean; followUpAt?: string | null; applyUrl?: string }>(req);
    if (b.applyUrl !== undefined && b.applyUrl && !safeUrl(b.applyUrl)) throw new Error("Apply URL must be an http(s) link.");
    updateJobFields(id, { notes: b.notes, starred: b.starred, followUpAt: b.followUpAt === undefined ? undefined : b.followUpAt, applyUrl: b.applyUrl });
    return { job: getJob(id) };
  });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/jobs/[id]">) {
  return handle(async () => {
    deleteJob(idFrom((await ctx.params).id));
    return { ok: true };
  });
}
