import type { Profile } from "../profile-schema";
import { candidateYears } from "../scoring";
import type { Job } from "../types";

/**
 * Profile as sent to the model. Contact details (email, phone) are stripped:
 * the model never needs them; they are added locally when documents are
 * rendered or forms are filled.
 */
export function profileForPrompt(p: Profile): string {
  const { basics, ...rest } = p;
  const safe = {
    basics: { fullName: basics.fullName, headline: basics.headline, location: basics.location, links: basics.links, summary: basics.summary },
    professionalYearsComputed: candidateYears(p),
    ...rest,
  };
  return JSON.stringify(safe, null, 1);
}

export function jobForPrompt(j: Job, maxChars = 24000): string {
  const salary =
    j.salaryMin || j.salaryMax
      ? `${j.salaryCurrency ?? ""} ${j.salaryMin ?? "?"}–${j.salaryMax ?? "?"} ${j.salaryPeriod ?? ""}`.trim()
      : j.salaryText ?? "not stated";
  const aiPolicy = (j.meta?.aiPolicy as { disclaimer?: string } | undefined)?.disclaimer;
  return [
    `Title: ${j.title}`,
    `Company: ${j.company}`,
    `Location (as listed): ${j.location || "not stated"}`,
    `Work arrangement (parsed): ${j.arrangement}`,
    `Employment type: ${j.employmentType ?? "not stated"}`,
    `Salary (as listed): ${salary}`,
    `Posted: ${j.postedAt?.slice(0, 10) ?? "unknown"}`,
    `Source: ${j.source}. Listing URL: ${j.url}${j.applyUrl && j.applyUrl !== j.url ? `. Apply URL: ${j.applyUrl}` : ""}`,
    ...(aiPolicy ? [`Employer AI disclaimer from the ATS: ${aiPolicy}`] : []),
    ...(j.meta?.descriptionIsSnippet ? ["NOTE: the description below is only a snippet from an aggregator."] : []),
    "",
    "Job description:",
    j.description.length > maxChars ? `${j.description.slice(0, maxChars)}\n[truncated]` : j.description,
  ].join("\n");
}
