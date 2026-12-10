import { body, handle } from "@/lib/api";
import { findMissingInfo, profileCompleteness, ProfileSchema } from "@/lib/profile-schema";
import { getProfile, profileUpdatedAt, saveProfile } from "@/lib/repo";

export async function GET() {
  return handle(() => {
    const profile = getProfile();
    return { profile, updatedAt: profileUpdatedAt(), completeness: profileCompleteness(profile), missing: findMissingInfo(profile) };
  });
}

export async function PUT(req: Request) {
  return handle(async () => {
    const parsed = ProfileSchema.safeParse(await body(req));
    if (!parsed.success) throw new Error(`Invalid profile: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`);
    const profile = saveProfile(parsed.data);
    return { profile, updatedAt: profileUpdatedAt(), completeness: profileCompleteness(profile), missing: findMissingInfo(profile) };
  });
}
