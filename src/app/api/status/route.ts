import { aiConfigured, AI_MODEL, WEB_RESEARCH } from "@/lib/ai/client";
import { handle } from "@/lib/api";
import { findMissingInfo, profileCompleteness } from "@/lib/profile-schema";
import { getProfile } from "@/lib/repo";
import type { AppStatus } from "@/lib/types";

export async function GET() {
  return handle(() => {
    const profile = getProfile();
    const status: AppStatus = {
      aiConfigured: aiConfigured(),
      aiModel: AI_MODEL,
      webResearch: WEB_RESEARCH,
      adzuna: !!(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY),
      jsearch: !!process.env.JSEARCH_API_KEY,
      browserChannel: process.env.BROWSER_CHANNEL || "chrome",
    };
    return { ...status, profileName: profile.basics.fullName, completeness: profileCompleteness(profile), missing: findMissingInfo(profile).length };
  });
}
