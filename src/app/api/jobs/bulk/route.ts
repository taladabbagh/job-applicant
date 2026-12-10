import { body, handle } from "@/lib/api";
import { enqueueAnalysis } from "@/lib/queue";
import { getJob, setStatus, updateJobFields } from "@/lib/repo";

export async function POST(req: Request) {
  return handle(async () => {
    const { ids, action } = await body<{ ids: number[]; action: "dismiss" | "restore" | "analyze" | "star" | "unstar" }>(req);
    if (!Array.isArray(ids) || !ids.length) throw new Error("No jobs selected.");
    if (action === "analyze") return { queue: enqueueAnalysis(ids) };
    let changed = 0;
    for (const id of ids) {
      const job = getJob(id);
      if (!job) continue;
      if (action === "dismiss" && job.status !== "dismissed" && ["discovered", "analyzed", "approved"].includes(job.status)) {
        setStatus(id, "dismissed", "Dismissed.");
        changed++;
      } else if (action === "restore" && job.status === "dismissed") {
        setStatus(id, job.analysis ? "analyzed" : "discovered", "Restored.");
        changed++;
      } else if (action === "star" || action === "unstar") {
        updateJobFields(id, { starred: action === "star" });
        changed++;
      }
    }
    return { changed };
  });
}
