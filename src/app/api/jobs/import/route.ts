import { body, handle } from "@/lib/api";
import { importJob, type ImportInput } from "@/lib/importers";
import { getJob, getProfile, upsertPosting } from "@/lib/repo";
import { db } from "@/lib/db";
import { fingerprint } from "@/lib/text";

export async function POST(req: Request) {
  return handle(async () => {
    const input = await body<ImportInput>(req);
    const { posting, method } = await importJob(input);
    if (!posting.title || !posting.company) throw new Error("Could not determine the job title and company. Paste the description and fill both fields.");
    const outcome = upsertPosting(posting, getProfile());
    const row = (posting.sourceJobId
      ? db().prepare("SELECT id FROM jobs WHERE source = ? AND source_job_id = ?").get(posting.source, posting.sourceJobId)
      : undefined) ?? db().prepare("SELECT id FROM jobs WHERE fingerprint = ?").get(fingerprint(posting.company, posting.title, posting.location));
    const id = (row as { id: number }).id;
    return { id, outcome, method, job: getJob(id) };
  });
}
