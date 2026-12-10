import { aiConfigured } from "@/lib/ai/client";
import { ApiError, handle } from "@/lib/api";
import { fileToText, profileFromCv } from "@/lib/importers";
import { getProfile } from "@/lib/repo";

// Returns a PREVIEW of the profile extracted from a CV. Nothing is saved until you confirm in the UI.
export async function POST(req: Request) {
  return handle(async () => {
    const form = await req.formData();
    const file = form.get("file");
    let text = String(form.get("text") ?? "");
    if (file instanceof File && file.size) {
      if (file.size > 8 * 1024 * 1024) throw new ApiError(413, "File too large (max 8 MB).");
      text = await fileToText(file.name, Buffer.from(await file.arrayBuffer()));
    }
    if (!text.trim()) throw new ApiError(400, "Upload a CV (.docx, .pdf, .txt) or paste its text.");
    if (!aiConfigured()) throw new ApiError(400, "CV import needs AI (ANTHROPIC_API_KEY). You can still edit every profile section by hand.");
    const profile = await profileFromCv(text, getProfile());
    return { profile, characters: text.length };
  });
}
