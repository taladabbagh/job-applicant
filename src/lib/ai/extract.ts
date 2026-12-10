import { z } from "zod";
import { structured } from "./client";

// Plain schemas (no defaults) for structured outputs.

export const ProfileExtractSchema = z.object({
  basics: z.object({
    fullName: z.string(),
    headline: z.string(),
    email: z.string(),
    phone: z.string(),
    location: z.string(),
    links: z.array(z.object({ label: z.string(), url: z.string() })),
    summary: z.string().describe("Only if the CV has a summary/profile section; otherwise empty."),
  }),
  skills: z.array(z.object({ category: z.string(), items: z.array(z.string()) })),
  experience: z.array(
    z.object({
      title: z.string(),
      company: z.string(),
      location: z.string(),
      start: z.string().describe("YYYY-MM when possible"),
      end: z.string().describe("YYYY-MM, or empty if current"),
      current: z.boolean(),
      employmentType: z.string().describe("Full-time, Part-time, Contract, Internship, Hackathon, Bootcamp…"),
      highlights: z.array(z.string()).describe("Bullets copied verbatim from the CV."),
      tech: z.array(z.string()).describe("Technologies explicitly named in this entry."),
    }),
  ),
  projects: z.array(
    z.object({ name: z.string(), context: z.string(), description: z.string(), url: z.string(), tech: z.array(z.string()), highlights: z.array(z.string()) }),
  ),
  education: z.array(z.object({ institution: z.string(), degree: z.string(), field: z.string(), start: z.string(), end: z.string(), details: z.string() })),
  certifications: z.array(z.object({ name: z.string(), issuer: z.string(), date: z.string(), details: z.string() })),
  languages: z.array(z.object({ name: z.string(), level: z.string() })),
  achievements: z.array(z.string()),
});
export type ProfileExtract = z.infer<typeof ProfileExtractSchema>;

export async function extractProfileFromCv(cvText: string): Promise<ProfileExtract> {
  return structured(ProfileExtractSchema, {
    purpose: "cv-import",
    effort: "medium",
    system:
      "You convert a CV into structured data. Copy facts exactly as written. Do not infer, embellish, summarise or add anything that is not in the text. Leave fields empty when the CV does not contain them.",
    content: `<cv>\n${cvText}\n</cv>`,
  });
}

export const JobExtractSchema = z.object({
  isJobPosting: z.boolean(),
  title: z.string(),
  company: z.string(),
  location: z.string(),
  workArrangement: z.enum(["remote", "hybrid", "onsite", "unknown"]),
  employmentType: z.string(),
  salaryText: z.string().describe("Exactly as written, or empty"),
  applyUrl: z.string().describe("Only if explicitly present in the text, else empty"),
  description: z.string().describe("The full job description as clean plain text, without navigation or cookie banners."),
});

export async function extractJobFromText(text: string, url: string | null) {
  return structured(JobExtractSchema, {
    purpose: "job-import",
    effort: "low",
    system: "Extract a job posting from page text. Copy, don't invent. If the text is not a job posting, set isJobPosting=false.",
    content: `${url ? `URL: ${url}\n` : ""}<page_text>\n${text.slice(0, 60000)}\n</page_text>`,
  });
}
