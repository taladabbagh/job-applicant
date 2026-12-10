import { handle } from "@/lib/api";
import { currentRun, listRuns } from "@/lib/discovery";
import { findMissingInfo, profileCompleteness } from "@/lib/profile-schema";
import { getProfile, listJobs, recentEvents, rescoreStale, stats } from "@/lib/repo";

export async function GET() {
  return handle(() => {
    const profile = getProfile();
    rescoreStale(profile);
    const s = stats();
    const top = listJobs({ status: ["discovered", "analyzed"], sort: "best", limit: 6 });
    const toReview = listJobs({ status: ["ready_for_review", "awaiting_submission"], sort: "newest", limit: 6 });
    const lastRun = currentRun() ?? listRuns(1)[0] ?? null;
    return {
      ...s,
      top,
      toReview,
      recent: recentEvents(12),
      lastRun,
      profile: { name: profile.basics.fullName, completeness: profileCompleteness(profile), missing: findMissingInfo(profile) },
    };
  });
}
