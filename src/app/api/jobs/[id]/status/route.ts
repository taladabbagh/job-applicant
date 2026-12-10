import { body, handle, idFrom } from "@/lib/api";
import { findApplicationConflicts, getJob, setStatus } from "@/lib/repo";
import { STATUS_META, type JobStatus } from "@/lib/types";

export async function POST(req: Request, ctx: RouteContext<"/api/jobs/[id]/status">) {
  return handle(async () => {
    const id = idFrom((await ctx.params).id);
    const { status, confirmDuplicate, note } = await body<{ status: JobStatus; confirmDuplicate?: boolean; note?: string }>(req);
    if (status === "approved" && !confirmDuplicate) {
      const conflicts = findApplicationConflicts(id);
      if (conflicts.length)
        return Response.json(
          { error: "Possible duplicate application", conflicts },
          { status: 409 },
        );
    }
    const job = setStatus(id, status, note ? `${STATUS_META[status].label}: ${note}` : undefined);
    return { job: job ?? getJob(id) };
  });
}
