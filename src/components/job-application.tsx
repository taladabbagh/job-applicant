"use client";

import { AlertTriangle, CheckCircle2, ClipboardList, Download, ExternalLink, FileText, Globe, Hand, MousePointerClick, PenLine, Plus, RefreshCw, Send, ShieldCheck, Sparkles, Trash2, UserRound, Wallet } from "lucide-react";
import { useState } from "react";
import type { FillReport } from "@/lib/automation";
import { api } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import type { ApplicationAnswer, Job, Materials, TailoredCv } from "@/lib/types";
import { BasisBadge, SourceLinks } from "./job-analysis";
import { useToast } from "./toast";
import { Badge, Button, Callout, Card, CardHeader, cn, Dialog, EmptyState, Field, Input, Switch, Tabs, Textarea } from "./ui";

const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

function CvPreview({ cv, name }: { cv: TailoredCv; name: string }) {
  return (
    <div className="rounded-lg border border-border bg-white px-7 py-6 text-[11.5px] leading-[1.45] text-[#1a1a1a] shadow-[var(--shadow-sm)]" style={{ fontFamily: "Calibri, Carlito, Arial, sans-serif" }}>
      <div className="text-center">
        <div className="text-[18px] font-bold">{name}</div>
        <div className="text-[12px]">{cv.headline}</div>
        <div className="mt-0.5 text-[10px] text-[#555]">Contact details added from your profile when the document is generated</div>
      </div>
      {cv.summary && <Section title="Summary"><p>{cv.summary}</p></Section>}
      {cv.skills.length > 0 && (
        <Section title="Skills">
          {cv.skills.map((s) => <p key={s.category}><b>{s.category}:</b> {s.items.join(", ")}</p>)}
        </Section>
      )}
      {cv.experience.length > 0 && (
        <Section title="Professional Experience">
          {cv.experience.map((e, i) => (
            <div key={i} className="mt-1.5">
              <div className="flex justify-between gap-2"><span><b>{e.title}</b> – {e.company}{e.location ? `, ${e.location}` : ""}</span><span className="shrink-0">{e.dates}</span></div>
              <ul className="ml-4 list-disc">{e.bullets.map((b, j) => <li key={j}>{b}</li>)}</ul>
            </div>
          ))}
        </Section>
      )}
      {cv.projects.length > 0 && (
        <Section title="Projects">
          {cv.projects.map((p, i) => (
            <div key={i} className="mt-1.5">
              <b>{p.name}</b>{p.context ? ` – ${p.context}` : ""}{p.tech.length ? <i> ({p.tech.join(", ")})</i> : null}
              <ul className="ml-4 list-disc">{p.bullets.map((b, j) => <li key={j}>{b}</li>)}</ul>
            </div>
          ))}
        </Section>
      )}
      {cv.education.length > 0 && (
        <Section title="Education">
          {cv.education.map((e, i) => (
            <div key={i}>
              <div className="flex justify-between gap-2"><span><b>{e.degree}</b> – {e.institution}</span><span className="shrink-0">{e.dates}</span></div>
              {e.details && <p>{e.details}</p>}
            </div>
          ))}
        </Section>
      )}
      {cv.certifications.length > 0 && <Section title="Certifications"><ul className="ml-4 list-disc">{cv.certifications.map((c, i) => <li key={i}>{c}</li>)}</ul></Section>}
      {cv.languages.length > 0 && <Section title="Languages"><p>{cv.languages.join("  |  ")}</p></Section>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <div className="mb-1 border-b border-[#999] text-[11px] font-bold tracking-[0.06em]">{title.toUpperCase()}</div>
      {children}
    </div>
  );
}

function CvEditor({ cv, onChange }: { cv: TailoredCv; onChange: (cv: TailoredCv) => void }) {
  const set = <K extends keyof TailoredCv>(k: K, v: TailoredCv[K]) => onChange({ ...cv, [k]: v });
  return (
    <div className="space-y-5">
      <Field label="Headline">{(id) => <Input id={id} value={cv.headline} onChange={(e) => set("headline", e.target.value)} />}</Field>
      <Field label="Summary" hint={`${wordCount(cv.summary)} words`}>{(id) => <Textarea id={id} rows={4} value={cv.summary} onChange={(e) => set("summary", e.target.value)} />}</Field>
      <div className="space-y-2">
        <div className="text-[12.5px] font-medium text-fg-2">Skills (one category per line: “Category: a, b, c”)</div>
        <Textarea
          aria-label="Skills"
          rows={Math.max(3, cv.skills.length + 1)}
          defaultValue={cv.skills.map((s) => `${s.category}: ${s.items.join(", ")}`).join("\n")}
          onBlur={(e) =>
            set(
              "skills",
              lines(e.target.value).map((l) => {
                const [cat, ...rest] = l.split(":");
                return rest.length ? { category: cat.trim(), items: rest.join(":").split(",").map((x) => x.trim()).filter(Boolean) } : { category: "Skills", items: cat.split(",").map((x) => x.trim()).filter(Boolean) };
              }),
            )
          }
        />
      </div>
      {cv.experience.map((e, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-border p-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_10rem]">
            <Input aria-label="Title" value={e.title} onChange={(ev) => set("experience", cv.experience.map((x, j) => (j === i ? { ...x, title: ev.target.value } : x)))} />
            <Input aria-label="Company" value={e.company} onChange={(ev) => set("experience", cv.experience.map((x, j) => (j === i ? { ...x, company: ev.target.value } : x)))} />
            <Input aria-label="Dates" value={e.dates} onChange={(ev) => set("experience", cv.experience.map((x, j) => (j === i ? { ...x, dates: ev.target.value } : x)))} />
          </div>
          <Textarea aria-label={`Bullets for ${e.company}`} rows={Math.max(3, e.bullets.length + 1)} value={e.bullets.join("\n")} onChange={(ev) => set("experience", cv.experience.map((x, j) => (j === i ? { ...x, bullets: ev.target.value.split("\n") } : x)))} onBlur={(ev) => set("experience", cv.experience.map((x, j) => (j === i ? { ...x, bullets: lines(ev.target.value) } : x)))} />
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => set("experience", cv.experience.filter((_, j) => j !== i))}>Remove</Button>
          </div>
        </div>
      ))}
      {cv.projects.map((p, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-border p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Input aria-label="Project name" value={p.name} onChange={(ev) => set("projects", cv.projects.map((x, j) => (j === i ? { ...x, name: ev.target.value } : x)))} />
            <Input aria-label="Project context" value={p.context} onChange={(ev) => set("projects", cv.projects.map((x, j) => (j === i ? { ...x, context: ev.target.value } : x)))} />
          </div>
          <Textarea aria-label={`Bullets for ${p.name}`} rows={Math.max(2, p.bullets.length + 1)} value={p.bullets.join("\n")} onChange={(ev) => set("projects", cv.projects.map((x, j) => (j === i ? { ...x, bullets: ev.target.value.split("\n") } : x)))} onBlur={(ev) => set("projects", cv.projects.map((x, j) => (j === i ? { ...x, bullets: lines(ev.target.value) } : x)))} />
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => set("projects", cv.projects.filter((_, j) => j !== i))}>Remove</Button>
          </div>
        </div>
      ))}
      <Field label="Certifications (one per line)">{(id) => <Textarea id={id} rows={3} defaultValue={cv.certifications.join("\n")} onBlur={(e) => set("certifications", lines(e.target.value))} />}</Field>
      <Field label="Languages (one per line)">{(id) => <Textarea id={id} rows={3} defaultValue={cv.languages.join("\n")} onBlur={(e) => set("languages", lines(e.target.value))} />}</Field>
      {cv.tailoringNotes.length > 0 && (
        <Callout tone="neutral" icon={<PenLine className="size-4" />} title="What was tailored">
          <ul className="space-y-0.5">{cv.tailoringNotes.map((n, i) => <li key={i}>• {n}</li>)}</ul>
        </Callout>
      )}
    </div>
  );
}

function AnswersEditor({ answers, onChange }: { answers: ApplicationAnswer[]; onChange: (a: ApplicationAnswer[]) => void }) {
  const upd = (i: number, patch: Partial<ApplicationAnswer>) => onChange(answers.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  return (
    <div className="space-y-3">
      {answers.map((a, i) => (
        <div key={i} className={cn("space-y-2 rounded-lg border p-3", a.needsYourInput ? "border-warning/50 bg-warning-soft/30" : "border-border")}>
          <div className="flex items-start gap-2">
            <Input aria-label="Question" value={a.question} onChange={(e) => upd(i, { question: e.target.value })} className="font-medium" />
            <Button size="sm" variant="ghost" aria-label="Remove question" onClick={() => onChange(answers.filter((_, j) => j !== i))}><Trash2 className="size-3.5" /></Button>
          </div>
          <Textarea aria-label="Answer" rows={4} value={a.answer} onChange={(e) => upd(i, { answer: e.target.value })} />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span className="text-muted">{a.notes}</span>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" className="accent-[var(--accent)]" checked={a.needsYourInput} onChange={(e) => upd(i, { needsYourInput: e.target.checked })} />
              <span className={a.needsYourInput ? "font-medium text-warning" : "text-muted"}>Needs my input</span>
            </label>
          </div>
        </div>
      ))}
      <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => onChange([...answers, { question: "", answer: "", notes: "", needsYourInput: true }])}>Add question</Button>
    </div>
  );
}

function BrowserAssistant({ job, onStatus }: { job: Job; onStatus: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<"open" | "fill" | "submit" | null>(null);
  const [report, setReport] = useState<FillReport | null>(null);
  const run = async (action: "open" | "fill") => {
    setBusy(action);
    try {
      const r = await api<{ report: FillReport }>(`/api/jobs/${job.id}/browser`, { body: { action } });
      setReport(r.report);
      if (r.report.blocked) toast.info("Your action is needed in the browser", r.report.blocked);
      else toast.success("Form pre-filled", `${r.report.filled.length} fields, ${r.report.uploaded.length} uploads. Review it in the browser window.`);
      onStatus();
    } catch (e) {
      toast.error("Browser assistant failed", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const markSubmitted = async () => {
    if (!confirm("Confirm: you personally submitted this application on the employer's site?")) return;
    setBusy("submit");
    try {
      await api(`/api/jobs/${job.id}/status`, { body: { status: "submitted", note: "Submitted by me." } });
      toast.success("Marked as submitted", "A follow-up reminder is set for 7 days from now.");
      onStatus();
    } catch (e) {
      toast.error("Could not update status", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const target = job.applyUrl ?? job.url;
  const hasUrl = /^https?:/.test(target);
  return (
    <Card>
      <CardHeader icon={<Globe className="size-4" />} title="Submit the application yourself" description="The assistant can open the form in your own browser and pre-fill it. It never clicks Submit." />
      <div className="space-y-4 px-5 pb-5">
        <Callout tone="neutral" icon={<Hand className="size-4" />}>
          It only types into empty text fields and attaches the documents you approved. It does <b>not</b> click any button, tick consent or declaration boxes, answer EEO, work-authorization or salary dropdowns, or solve CAPTCHAs. Those stay with you.
        </Callout>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" icon={<MousePointerClick className="size-4" />} loading={busy === "open"} disabled={!hasUrl || !!busy} onClick={() => run("open")}>Open & pre-fill</Button>
          <Button icon={<RefreshCw className="size-4" />} loading={busy === "fill"} disabled={!hasUrl || !!busy} onClick={() => run("fill")}>Fill current page</Button>
          {hasUrl && (
            <a href={target} target="_blank" rel="noreferrer noopener" className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-fg-2 hover:bg-surface-2">
              Open manually <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>
        {report && (
          <div className="space-y-3 rounded-lg border border-border p-3 text-[12.5px]">
            <div className="flex flex-wrap gap-3 font-medium">
              <span className="text-success">{report.filled.length} filled</span>
              <span className="text-success">{report.uploaded.length} uploaded</span>
              <span className="text-warning">{report.needsYou.length} need you</span>
              {report.captcha && <span className="text-danger">CAPTCHA present: solve it yourself</span>}
            </div>
            {report.blocked && <p className="text-warning">{report.blocked}</p>}
            {report.needsYou.length > 0 && (
              <details open>
                <summary className="cursor-pointer text-muted">Fields for you</summary>
                <ul className="mt-1.5 space-y-1">{report.needsYou.map((n, i) => <li key={i}><b className="font-medium">{n.label}</b>: <span className="text-muted">{n.reason}</span></li>)}</ul>
              </details>
            )}
            {report.filled.length > 0 && (
              <details>
                <summary className="cursor-pointer text-muted">Filled fields</summary>
                <ul className="mt-1.5 space-y-1">{report.filled.map((n, i) => <li key={i}><b className="font-medium">{n.label}</b>: <span className="text-muted">{n.value}</span></li>)}</ul>
              </details>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-[12.5px] text-muted">After you submit on the employer’s site, record it here.</p>
          <Button icon={<Send className="size-4" />} loading={busy === "submit"} disabled={job.status !== "awaiting_submission"} onClick={markSubmitted}>I submitted it</Button>
        </div>
      </div>
    </Card>
  );
}

export function ApplicationView({ job, materials, versions, aiConfigured, onChanged, candidateName }: { candidateName?: string; job: Job; materials: Materials | null; versions: { version: number; createdAt: string; generatedBy: string; approved: boolean }[]; aiConfigured: boolean; onChanged: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState<Materials | null>(materials);
  const [baseVersion, setBaseVersion] = useState(materials ? `${materials.version}-${materials.updatedAt}` : "");
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<"cv" | "letter" | "answers" | "salary">("cv");
  const [busy, setBusy] = useState<string | null>(null);
  const [regenOpen, setRegenOpen] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [questions, setQuestions] = useState("");
  const [checks, setChecks] = useState({ read: false, true: false, policy: false });

  // Sync when the server copy changes (new version generated / approved).
  const serverKey = materials ? `${materials.version}-${materials.updatedAt}` : "";
  if (serverKey !== baseVersion && !dirty) {
    setBaseVersion(serverKey);
    setDraft(materials);
  }

  const update = (m: Materials) => {
    setDraft(m);
    setDirty(true);
  };

  const generate = async () => {
    setBusy("generate");
    try {
      await api(`/api/jobs/${job.id}/materials`, { body: { instructions: instructions || undefined, questions: lines(questions) } });
      toast.success("Drafts ready", "Review every line before approving. Nothing is sent anywhere.");
      setRegenOpen(false);
      setDirty(false);
      onChanged();
    } catch (e) {
      toast.error("Drafting failed", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const baseline = async () => {
    setBusy("baseline");
    try {
      await api(`/api/jobs/${job.id}/materials/baseline`, { body: {} });
      setDirty(false);
      onChanged();
    } catch (e) {
      toast.error("Could not create baseline", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const save = async () => {
    if (!draft) return;
    setBusy("save");
    try {
      await api(`/api/jobs/${job.id}/materials`, { method: "PUT", body: draft });
      setDirty(false);
      toast.success("Changes saved", "Edits reset approval. Approve again when you're happy.");
      onChanged();
    } catch (e) {
      toast.error("Save failed", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const approve = async (approved: boolean) => {
    setBusy("approve");
    try {
      await api(`/api/jobs/${job.id}/materials/approve`, { body: { approved } });
      toast.success(approved ? "Approved" : "Approval withdrawn", approved ? "Now open the application and submit it yourself." : undefined);
      onChanged();
    } catch (e) {
      toast.error("Could not update approval", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (!draft) {
    return (
      <Card>
        <EmptyState
          icon={<ClipboardList className="size-5" />}
          title={job.status === "preparing" ? "Drafting…" : "No application materials yet"}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {aiConfigured && <Button variant="primary" icon={<Sparkles className="size-4" />} loading={busy === "generate"} disabled={!!busy} onClick={() => setRegenOpen(true)}>Draft with AI</Button>}
              <Button variant={aiConfigured ? undefined : "primary"} icon={<UserRound className="size-4" />} loading={busy === "baseline"} disabled={!!busy} onClick={baseline}>Start from my profile</Button>
            </div>
          }
        >
          {aiConfigured ? "AI drafts a tailored ATS-friendly CV, a cover letter if useful, answers to application questions, salary guidance and interview talking points: all grounded in your profile. Or start from your untailored profile and edit by hand." : "Start from your profile, then tailor the CV and letter by hand."}
        </EmptyState>
        {regenDialog()}
      </Card>
    );
  }

  function regenDialog() {
    return (
      <Dialog
        open={regenOpen}
        onClose={() => setRegenOpen(false)}
        wide
        title={draft ? "Generate a new draft version" : "Draft application materials"}
        description="Creates a new version. Earlier versions are kept."
        footer={
          <>
            <Button variant="ghost" onClick={() => setRegenOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={busy === "generate"} icon={<Sparkles className="size-4" />} onClick={generate}>Generate</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Application questions (one per line, optional)" hint="Copy them from the application form. Existing questions are kept.">
            {(id) => <Textarea id={id} rows={5} value={questions} onChange={(e) => setQuestions(e.target.value)} placeholder={"Why do you want to work at …?\nDescribe a project you're proud of."} />}
          </Field>
          <Field label="Instructions (optional)" hint="e.g. “Emphasise the multi-tenant backend work”, “Keep the letter under 200 words”.">
            {(id) => <Textarea id={id} rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} />}
          </Field>
          {dirty && <Callout tone="warning" icon={<AlertTriangle className="size-4" />}>You have unsaved edits. Generating a new version will discard them.</Callout>}
        </div>
      </Dialog>
    );
  }

  const unresolved = draft.answers.filter((a) => a.needsYourInput).length;
  const policyRelevant = draft.integrityWarnings.some((w) => w.startsWith("Employer AI policy"));
  const canApprove = checks.read && checks.true && (!policyRelevant || checks.policy) && !dirty;

  return (
    <div className="space-y-6">
      {regenDialog()}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
          <Badge tone={draft.approved ? "success" : "warning"}>{draft.approved ? "Approved" : "Draft"}</Badge>
          <span>Version {draft.version} of {versions.length} · {draft.generatedBy === "ai" ? "AI draft" : "from profile"} · updated {timeAgo(draft.updatedAt)}</span>
          {dirty && <span className="font-medium text-warning">· unsaved changes</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          {dirty && <Button variant="primary" loading={busy === "save"} onClick={save}>Save changes</Button>}
          {aiConfigured && <Button icon={<Sparkles className="size-4" />} disabled={!!busy} onClick={() => setRegenOpen(true)}>{draft.generatedBy === "ai" ? "Regenerate" : "Draft with AI"}</Button>}
          <a href={`/api/jobs/${job.id}/documents/cv`} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-sm font-medium hover:bg-surface-2"><Download className="size-4" />CV .docx</a>
          {draft.coverLetter.text && <a href={`/api/jobs/${job.id}/documents/cover-letter`} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-sm font-medium hover:bg-surface-2"><FileText className="size-4" />Letter .docx</a>}
        </div>
      </div>

      {draft.integrityWarnings.length > 0 && (
        <Callout tone="warning" icon={<AlertTriangle className="size-4" />} title="Check before approving">
          <ul className="space-y-1">{draft.integrityWarnings.map((w, i) => <li key={i}>• {w}</li>)}</ul>
        </Callout>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <Card>
          <div className="px-5 pt-2">
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { id: "cv", label: "CV" },
                { id: "letter", label: "Cover letter", badge: draft.coverLetter.recommended ? undefined : <span className="text-[11px] text-faint">optional</span> },
                { id: "answers", label: "Questions", badge: unresolved ? <Badge tone="warning">{unresolved}</Badge> : <span className="text-[11px] text-faint">{draft.answers.length}</span> },
                { id: "salary", label: "Salary & prep" },
              ]}
            />
          </div>
          <div className="p-5">
            {tab === "cv" && <CvEditor key={`${draft.version}-${baseVersion}`} cv={draft.cv} onChange={(cv) => update({ ...draft, cv })} />}
            {tab === "letter" && (
              <div className="space-y-4">
                <Switch checked={draft.coverLetter.recommended} onChange={(v) => update({ ...draft, coverLetter: { ...draft.coverLetter, recommended: v } })} label="Include a cover letter" description={draft.coverLetter.reason} />
                <Field label="Letter" hint={`${wordCount(draft.coverLetter.text)} words · aim for 180–280`}>
                  {(id) => <Textarea id={id} rows={16} value={draft.coverLetter.text} onChange={(e) => update({ ...draft, coverLetter: { ...draft.coverLetter, text: e.target.value } })} className="font-[inherit] leading-[1.7]" />}
                </Field>
              </div>
            )}
            {tab === "answers" && <AnswersEditor answers={draft.answers} onChange={(answers) => update({ ...draft, answers })} />}
            {tab === "salary" && (
              <div className="space-y-5">
                {draft.salary ? (
                  <div className="rounded-lg border border-border p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-2 text-[13px] font-semibold"><Wallet className="size-4 text-muted" />Salary suggestion</span>
                      <BasisBadge basis={draft.salary.basis} />
                    </div>
                    {draft.salary.target != null ? (
                      <div className="tabular text-[22px] font-semibold tracking-tight">
                        {draft.salary.currency} {draft.salary.low?.toLocaleString()} – {draft.salary.high?.toLocaleString()}
                        <span className="ml-2 text-[13px] font-normal text-muted">target {draft.salary.target.toLocaleString()} / {draft.salary.period}</span>
                      </div>
                    ) : (
                      <div className="text-[14px] text-muted">Not enough data to suggest a number.</div>
                    )}
                    <p className="mt-2 text-[13px] leading-relaxed text-fg-2">{draft.salary.rationale}</p>
                    <div className="mt-2"><SourceLinks urls={draft.salary.sources} /></div>
                  </div>
                ) : (
                  <p className="text-[13px] text-muted">No salary research for this version.</p>
                )}
                {draft.talkingPoints.length > 0 && (
                  <div>
                    <div className="mb-2 text-[13px] font-semibold">Interview talking points</div>
                    <ul className="space-y-1.5 text-[13px] leading-relaxed">{draft.talkingPoints.map((t, i) => <li key={i} className="flex gap-2"><span className="text-accent">•</span>{t}</li>)}</ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>

        <div className="space-y-6 xl:sticky xl:top-6 xl:self-start">
          <div>
            <div className="mb-2 flex items-center justify-between text-[12.5px] text-muted">
              <span>ATS preview (single column, standard headings)</span>
            </div>
            <div className="max-h-[60vh] overflow-y-auto rounded-lg">
              <CvPreview cv={draft.cv} name={candidateName || "Your name"} />
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader icon={<ShieldCheck className="size-4" />} title="Your approval" description="Only approved materials can be downloaded into forms by the browser assistant." />
          <div className="space-y-3 px-5 pb-5">
            {draft.approved ? (
              <>
                <Callout tone="success" icon={<CheckCircle2 className="size-4" />} title={`You approved version ${draft.version}`}>
                  {draft.approvedAt ? `On ${new Date(draft.approvedAt).toLocaleString()}.` : ""} Any edit will require approving again.
                </Callout>
                <Button size="sm" variant="ghost" loading={busy === "approve"} onClick={() => approve(false)}>Withdraw approval</Button>
              </>
            ) : (
              <>
                {[
                  { k: "read" as const, label: "I read the CV, letter and every answer in full." },
                  { k: "true" as const, label: "Everything is true and I can talk about each point in an interview." },
                  ...(policyRelevant ? [{ k: "policy" as const, label: "I read the employer's AI policy and these materials comply with it." }] : []),
                ].map((c) => (
                  <label key={c.k} className="flex cursor-pointer items-start gap-2.5 text-[13px]">
                    <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={checks[c.k]} onChange={(e) => setChecks({ ...checks, [c.k]: e.target.checked })} />
                    {c.label}
                  </label>
                ))}
                {unresolved > 0 && <p className="text-[12.5px] text-warning">{unresolved} answer{unresolved > 1 ? "s are" : " is"} marked “needs my input”. Complete or remove them first, or answer those directly in the form.</p>}
                {dirty && <p className="text-[12.5px] text-warning">Save your changes before approving.</p>}
                <Button variant="primary" icon={<CheckCircle2 className="size-4" />} disabled={!canApprove} loading={busy === "approve"} onClick={() => approve(true)}>Approve materials</Button>
              </>
            )}
          </div>
        </Card>
        {draft.approved ? (
          <BrowserAssistant job={job} onStatus={onChanged} />
        ) : (
          <Card>
            <EmptyState icon={<Globe className="size-5" />} title="Approve first" className="py-10">
              Once you approve the materials, you can open the application in your browser with fields pre-filled, then review and submit it yourself.
            </EmptyState>
          </Card>
        )}
      </div>
    </div>
  );
}
