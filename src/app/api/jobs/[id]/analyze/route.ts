import { aiConfigured } from "@/lib/ai/client";
import { ApiError, handle, idFrom } from "@/lib/api";
import { enqueueAnalysis } from "@/lib/queue";

export async function POST(_req: Request, ctx: RouteContext<"/api/jobs/[id]/analyze">) {
  return handle(async () => {
    if (!aiConfigured()) throw new ApiError(400, "AI analysis needs ANTHROPIC_API_KEY in .env.local (or `ant auth login`). The heuristic pre-score is still available.");
    return { queue: enqueueAnalysis([idFrom((await ctx.params).id)]) };
  });
}
