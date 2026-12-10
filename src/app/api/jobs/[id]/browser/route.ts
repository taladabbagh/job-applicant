import { body, handle, idFrom } from "@/lib/api";
import { fillCurrentPage, openAndFill } from "@/lib/automation";

export async function POST(req: Request, ctx: RouteContext<"/api/jobs/[id]/browser">) {
  return handle(async () => {
    const id = idFrom((await ctx.params).id);
    const { action } = await body<{ action: "open" | "fill" }>(req);
    const report = action === "fill" ? await fillCurrentPage(id) : await openAndFill(id);
    return { report };
  });
}
