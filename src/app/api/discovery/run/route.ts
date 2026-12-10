import { body, handle } from "@/lib/api";
import { currentRun, listRuns, startDiscovery } from "@/lib/discovery";

export async function GET() {
  return handle(() => ({ current: currentRun(), runs: listRuns(10) }));
}

export async function POST(req: Request) {
  return handle(async () => {
    const b = await body<{ sources?: string[] }>(req).catch(() => ({}) as { sources?: string[] });
    const id = startDiscovery(b.sources);
    return { runId: id, current: currentRun() };
  });
}
