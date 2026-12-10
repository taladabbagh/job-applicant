import { AlignmentType, BorderStyle, Document, LevelFormat, Packer, Paragraph, TabStopPosition, TabStopType, TextRun } from "docx";
import fs from "node:fs";
import path from "node:path";
import { DOCS_DIR } from "./db";
import type { Profile } from "./profile-schema";
import type { Job, Materials } from "./types";

// ATS-safe layout: one column, no tables/text boxes/images, standard section
// headings, real text (not images), common font.

const FONT = "Calibri";

const heading = (text: string) =>
  new Paragraph({
    spacing: { before: 220, after: 80 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "999999", space: 2 } },
    children: [new TextRun({ text: text.toUpperCase(), bold: true, size: 22, font: FONT, characterSpacing: 20 })],
  });

const bullet = (text: string) =>
  new Paragraph({ numbering: { reference: "bullets", level: 0 }, spacing: { after: 40 }, children: [new TextRun({ text, size: 20, font: FONT })] });

const lineWithRight = (left: TextRun[], right: string) =>
  new Paragraph({
    tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX }],
    spacing: { before: 120, after: 40 },
    children: [...left, new TextRun({ text: `\t${right}`, size: 20, font: FONT })],
  });

function contactLine(p: Profile): string {
  return [p.basics.location, p.basics.phone, p.basics.email, ...p.basics.links.map((l) => l.url.replace(/^https?:\/\/(www\.)?/, ""))]
    .filter(Boolean)
    .join("  |  ");
}

export async function renderCvDocx(m: Materials, profile: Profile): Promise<Buffer> {
  const cv = m.cv;
  const children: Paragraph[] = [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [new TextRun({ text: profile.basics.fullName, bold: true, size: 36, font: FONT })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [new TextRun({ text: cv.headline, size: 22, font: FONT })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new TextRun({ text: contactLine(profile), size: 18, font: FONT })] }),
  ];
  if (cv.summary) {
    children.push(heading("Summary"), new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: cv.summary, size: 20, font: FONT })] }));
  }
  if (cv.skills.length) {
    children.push(heading("Skills"));
    for (const s of cv.skills)
      children.push(new Paragraph({ spacing: { after: 30 }, children: [new TextRun({ text: `${s.category}: `, bold: true, size: 20, font: FONT }), new TextRun({ text: s.items.join(", "), size: 20, font: FONT })] }));
  }
  if (cv.experience.length) {
    children.push(heading("Professional Experience"));
    for (const e of cv.experience) {
      children.push(
        lineWithRight([new TextRun({ text: e.title, bold: true, size: 21, font: FONT }), new TextRun({ text: ` – ${e.company}${e.location ? `, ${e.location}` : ""}`, size: 21, font: FONT })], e.dates),
      );
      e.bullets.forEach((b) => children.push(bullet(b)));
    }
  }
  if (cv.projects.length) {
    children.push(heading("Projects"));
    for (const p of cv.projects) {
      children.push(
        new Paragraph({
          spacing: { before: 100, after: 30 },
          children: [
            new TextRun({ text: p.name, bold: true, size: 21, font: FONT }),
            new TextRun({ text: p.context ? ` – ${p.context}` : "", size: 20, font: FONT }),
            new TextRun({ text: p.tech.length ? ` (${p.tech.join(", ")})` : "", size: 20, italics: true, font: FONT }),
          ],
        }),
      );
      p.bullets.forEach((b) => children.push(bullet(b)));
    }
  }
  if (cv.education.length) {
    children.push(heading("Education"));
    for (const e of cv.education) {
      children.push(lineWithRight([new TextRun({ text: e.degree, bold: true, size: 21, font: FONT }), new TextRun({ text: ` – ${e.institution}`, size: 21, font: FONT })], e.dates));
      if (e.details) children.push(new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: e.details, size: 20, font: FONT })] }));
    }
  }
  if (cv.certifications.length) {
    children.push(heading("Certifications"));
    cv.certifications.forEach((c) => children.push(bullet(c)));
  }
  if (cv.languages.length) {
    children.push(heading("Languages"), new Paragraph({ children: [new TextRun({ text: cv.languages.join("  |  "), size: 20, font: FONT })] }));
  }

  const doc = new Document({
    creator: profile.basics.fullName,
    title: `${profile.basics.fullName} – CV`,
    styles: { default: { document: { run: { font: FONT, size: 20 } } } },
    numbering: {
      config: [{ reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 240 } } } }] }],
    },
    sections: [{ properties: { page: { margin: { top: 720, bottom: 720, left: 864, right: 864 } } }, children }],
  });
  return Buffer.from(await Packer.toBuffer(doc));
}

export async function renderCoverLetterDocx(m: Materials, profile: Profile, job: Job): Promise<Buffer> {
  const paras = m.coverLetter.text.split(/\n{2,}/).map((t) => t.trim()).filter(Boolean);
  const doc = new Document({
    creator: profile.basics.fullName,
    title: `${profile.basics.fullName} – Cover letter – ${job.company}`,
    styles: { default: { document: { run: { font: FONT, size: 22 } } } },
    sections: [
      {
        properties: { page: { margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } } },
        children: [
          new Paragraph({ children: [new TextRun({ text: profile.basics.fullName, bold: true, size: 28, font: FONT })] }),
          new Paragraph({ spacing: { after: 300 }, children: [new TextRun({ text: contactLine(profile), size: 18, font: FONT })] }),
          new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: `${job.company} – ${job.title}`, bold: true, size: 22, font: FONT })] }),
          ...paras.map((t) => new Paragraph({ spacing: { after: 180 }, children: [new TextRun({ text: t, size: 22, font: FONT })] })),
        ],
      },
    ],
  });
  return Buffer.from(await Packer.toBuffer(doc));
}

export function docFileName(profile: Profile, job: Job, kind: "CV" | "Cover_Letter"): string {
  const clean = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "");
  return `${clean(profile.basics.fullName || "Candidate")}_${kind}_${clean(job.company).slice(0, 30)}.docx`;
}

/** Writes approved documents to data/documents/job-<id>/ for upload by the browser assistant. */
export async function writeJobDocuments(m: Materials, profile: Profile, job: Job): Promise<{ cv: string; coverLetter: string | null }> {
  const dir = path.join(DOCS_DIR, `job-${job.id}`);
  fs.mkdirSync(dir, { recursive: true });
  const cvPath = path.join(dir, docFileName(profile, job, "CV"));
  fs.writeFileSync(cvPath, await renderCvDocx(m, profile));
  let clPath: string | null = null;
  if (m.coverLetter.recommended && m.coverLetter.text.trim()) {
    clPath = path.join(dir, docFileName(profile, job, "Cover_Letter"));
    fs.writeFileSync(clPath, await renderCoverLetterDocx(m, profile, job));
  }
  return { cv: cvPath, coverLetter: clPath };
}

/** A baseline (non-tailored) CV built straight from the profile, available without AI. */
export function baseMaterialsFromProfile(profile: Profile, jobId: number): Omit<Materials, "version"> {
  const fmt = (s: string) => {
    const m = /^(\d{4})-(\d{2})/.exec(s);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1).toLocaleString("en-US", { month: "short", year: "numeric" }) : s;
  };
  return {
    jobId,
    createdAt: "",
    updatedAt: "",
    generatedBy: "manual",
    cv: {
      headline: profile.basics.headline,
      summary: profile.basics.summary,
      skills: profile.skills,
      experience: profile.experience.map((e) => ({
        title: e.title,
        company: e.company,
        location: e.location,
        dates: `${fmt(e.start)} – ${e.current ? "Present" : fmt(e.end)}`,
        bullets: e.highlights,
      })),
      projects: profile.projects.map((p) => ({ name: p.name, context: p.context, bullets: p.description ? [p.description, ...p.highlights] : p.highlights, tech: p.tech })),
      education: profile.education.map((e) => ({ degree: [e.degree, e.field].filter(Boolean).join(" in "), institution: e.institution, dates: `${fmt(e.start)} – ${fmt(e.end)}`, details: e.details })),
      certifications: profile.certifications.map((c) => [c.name, c.issuer, c.details].filter(Boolean).join(", ") + (c.date ? ` (${c.date})` : "")),
      languages: profile.languages.map((l) => `${l.name}: ${l.level}`),
      tailoringNotes: ["Baseline CV copied from your profile. Not tailored to this job."],
    },
    coverLetter: { recommended: false, reason: "Not drafted. Write one yourself or configure AI to draft it.", text: "" },
    answers: [],
    salary: null,
    talkingPoints: [],
    integrityWarnings: [],
    approved: false,
    approvedAt: null,
  };
}
