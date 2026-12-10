import { ApiError, handle, idFrom } from "@/lib/api";
import { docFileName, renderCoverLetterDocx, renderCvDocx } from "@/lib/documents";
import { getJob, getMaterials, getProfile } from "@/lib/repo";

export async function GET(_req: Request, ctx: RouteContext<"/api/jobs/[id]/documents/[kind]">) {
  return handle(async () => {
    const { id: raw, kind } = await ctx.params;
    const id = idFrom(raw);
    const job = getJob(id);
    const m = getMaterials(id);
    if (!job || !m) throw new ApiError(404, "No materials for this job yet.");
    const profile = getProfile();
    const isCv = kind === "cv";
    const buf = isCv ? await renderCvDocx(m, profile) : await renderCoverLetterDocx(m, profile, job);
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${docFileName(profile, job, isCv ? "CV" : "Cover_Letter")}"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
