"use client";

import { Award, BookOpen, Briefcase, CircleHelp, FileUp, FolderGit2, GraduationCap, Languages, MessageSquareQuote, Plus, Save, ShieldCheck, SlidersHorizontal, Trash2, Undo2, UserRound, Wrench } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Page, PageHeader } from "@/components/shell";
import { useToast } from "@/components/toast";
import { Button, Callout, Card, CardHeader, cn, Dialog, ErrorState, Field, Input, Meter, Skeleton, Switch, TagInput, Textarea } from "@/components/ui";
import { api, useFetch } from "@/lib/client";
import { newId, type MissingInfo, type Profile } from "@/lib/profile-schema";

interface ProfileResponse { profile: Profile; updatedAt: string | null; completeness: number; missing: MissingInfo[] }

const SECTIONS = [
  { id: "basics", label: "Basics", icon: UserRound },
  { id: "authorization", label: "Work authorization", icon: ShieldCheck },
  { id: "preferences", label: "Preferences", icon: SlidersHorizontal },
  { id: "skills", label: "Skills", icon: Wrench },
  { id: "experience", label: "Experience", icon: Briefcase },
  { id: "projects", label: "Projects", icon: FolderGit2 },
  { id: "education", label: "Education", icon: GraduationCap },
  { id: "certifications", label: "Certifications", icon: Award },
  { id: "languages", label: "Languages", icon: Languages },
  { id: "writing", label: "Writing style", icon: BookOpen },
  { id: "answers", label: "Saved answers", icon: MessageSquareQuote },
];

const MISSING_TO_SECTION: Record<string, string> = {
  citizenship: "authorization", authorized: "authorization", salary: "preferences", notice: "preferences", relocation: "preferences",
  project_links: "projects", metrics: "experience", writing: "writing", summary: "basics",
};

const toLines = (a: string[]) => a.join("\n");
const fromLines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

function Section({ id, title, description, icon, children, actions }: { id: string; title: string; description?: string; icon: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <Card as="section" id={id} className="scroll-mt-6">
      <CardHeader icon={icon} title={title} description={description} actions={actions} />
      <div className="space-y-4 px-5 pb-5">{children}</div>
    </Card>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
}

export default function ProfilePage() {
  const toast = useToast();
  const { data, error, reload } = useFetch<ProfileResponse>("/api/profile");
  const [p, setP] = useState<Profile | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<Profile | null>(null);
  const [importing, setImporting] = useState(false);
  const [importErr, setImportErr] = useState<string | null>(null);
  const [synced, setSynced] = useState<string | null>(null);

  const serverKey = data ? `${data.updatedAt}` : null;
  if (data && serverKey !== synced && !dirty) {
    setSynced(serverKey);
    setP(data.profile);
  }

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (fn: (p: Profile) => Profile) => {
    setP((cur) => (cur ? fn(cur) : cur));
    setDirty(true);
  };

  const save = async (profile = p) => {
    if (!profile) return;
    setSaving(true);
    try {
      await api("/api/profile", { method: "PUT", body: profile });
      setDirty(false);
      toast.success("Profile saved", "Pre-scores for all jobs were recalculated.");
      reload();
    } catch (e) {
      toast.error("Could not save", (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const runImport = async (form: FormData) => {
    setImporting(true);
    setImportErr(null);
    try {
      const r = await api<{ profile: Profile }>("/api/profile/import", { form });
      setImportPreview(r.profile);
    } catch (e) {
      setImportErr((e as Error).message);
    } finally {
      setImporting(false);
    }
  };

  if (error) return <Page><ErrorState message={error} onRetry={reload} /></Page>;
  if (!p || !data)
    return (
      <Page>
        <Skeleton className="mb-6 h-10 w-64" />
        <div className="space-y-6">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-xl" />)}</div>
      </Page>
    );

  return (
    <Page>
      <PageHeader
        title="Your profile"
        description="The single source of truth. Every analysis, CV and answer is built from what's here and nothing else. Keep it accurate; the assistant will never add to it."
        actions={
          <>
            <Button icon={<FileUp className="size-4" />} onClick={() => setImportOpen(true)}>Import from CV</Button>
            <Button variant="primary" icon={<Save className="size-4" />} loading={saving} disabled={!dirty} onClick={() => save()}>Save</Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <div className="sticky top-6 space-y-5">
            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-baseline justify-between text-[13px]">
                <span className="font-medium">Completeness</span>
                <span className="tabular font-semibold">{data.completeness}%</span>
              </div>
              <Meter value={data.completeness} tone="accent" className="mt-2" />
            </div>
            <nav aria-label="Profile sections" className="space-y-0.5">
              {SECTIONS.map(({ id, label, icon: Icon }) => (
                <a key={id} href={`#${id}`} className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-muted hover:bg-surface-2 hover:text-fg">
                  <Icon className="size-4" />
                  {label}
                </a>
              ))}
            </nav>
          </div>
        </aside>

        <div className="min-w-0 space-y-6">
          {data.missing.length > 0 && (
            <Card className="border-warning/40">
              <CardHeader icon={<CircleHelp className="size-4 text-warning" />} title="Questions only you can answer" description="Your CV doesn't say these. They decide eligibility, ranking and form answers. Fill them in below." />
              <ul className="grid gap-2 px-5 pb-5 md:grid-cols-2">
                {data.missing.map((m) => (
                  <li key={m.key} id={m.key}>
                    <a href={`#${MISSING_TO_SECTION[m.key] ?? "basics"}`} className="block h-full rounded-lg border border-border p-3 hover:border-border-strong">
                      <div className="flex items-center gap-2 text-[11.5px] font-medium text-muted">
                        <span className={cn("rounded px-1.5 py-0.5", m.severity === "important" ? "bg-warning-soft text-warning" : "bg-surface-2")}>{m.severity}</span>
                        {m.section}
                      </div>
                      <div className="mt-1.5 text-[13px] font-medium leading-snug">{m.question}</div>
                      <div className="mt-0.5 text-[12px] leading-snug text-muted">{m.why}</div>
                    </a>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Section id="basics" title="Basics" icon={<UserRound className="size-4" />} description="Contact details stay on this computer: they're added to documents and forms locally and never sent to the AI.">
            <Grid>
              <Field label="Full name">{(id) => <Input id={id} value={p.basics.fullName} onChange={(e) => set((x) => ({ ...x, basics: { ...x.basics, fullName: e.target.value } }))} />}</Field>
              <Field label="Headline">{(id) => <Input id={id} value={p.basics.headline} onChange={(e) => set((x) => ({ ...x, basics: { ...x.basics, headline: e.target.value } }))} />}</Field>
              <Field label="Email">{(id) => <Input id={id} type="email" value={p.basics.email} onChange={(e) => set((x) => ({ ...x, basics: { ...x.basics, email: e.target.value } }))} />}</Field>
              <Field label="Phone">{(id) => <Input id={id} type="tel" value={p.basics.phone} onChange={(e) => set((x) => ({ ...x, basics: { ...x.basics, phone: e.target.value } }))} />}</Field>
              <Field label="Location">{(id) => <Input id={id} value={p.basics.location} onChange={(e) => set((x) => ({ ...x, basics: { ...x.basics, location: e.target.value } }))} />}</Field>
              <Field label="Links (one per line: Label | URL)">
                {(id) => (
                  <Textarea
                    id={id}
                    rows={3}
                    defaultValue={p.basics.links.map((l) => `${l.label} | ${l.url}`).join("\n")}
                    onBlur={(e) => set((x) => ({ ...x, basics: { ...x.basics, links: fromLines(e.target.value).map((l) => { const [label, ...u] = l.split("|"); return u.length ? { label: label.trim(), url: u.join("|").trim() } : { label: "Link", url: label.trim() }; }) } }))}
                  />
                )}
              </Field>
            </Grid>
            <Field label="Professional summary" hint="In your own words. Used as the base for tailored summaries.">
              {(id) => <Textarea id={id} rows={4} value={p.basics.summary} onChange={(e) => set((x) => ({ ...x, basics: { ...x.basics, summary: e.target.value } }))} />}
            </Field>
          </Section>

          <Section id="authorization" title="Work authorization" icon={<ShieldCheck className="size-4" />} description="Used to judge eligibility. Never guessed: if it's empty, analyses will say eligibility is uncertain.">
            <Grid>
              <Field label="Citizenship(s) / passports">{() => <TagInput label="Citizenships" value={p.workAuthorization.citizenships} onChange={(v) => set((x) => ({ ...x, workAuthorization: { ...x.workAuthorization, citizenships: v } }))} placeholder="e.g. Jordanian" />}</Field>
              <Field label="Already authorized to work in">{() => <TagInput label="Authorized regions" value={p.workAuthorization.authorizedRegions} onChange={(v) => set((x) => ({ ...x, workAuthorization: { ...x.workAuthorization, authorizedRegions: v } }))} placeholder="e.g. Israel" />}</Field>
              <Field label="Would need sponsorship for">{() => <TagInput label="Needs sponsorship" value={p.workAuthorization.needsSponsorshipFor} onChange={(v) => set((x) => ({ ...x, workAuthorization: { ...x.workAuthorization, needsSponsorshipFor: v } }))} placeholder="e.g. EU, UAE" />}</Field>
              <Field label="Notes">{(id) => <Textarea id={id} rows={2} value={p.workAuthorization.notes} onChange={(e) => set((x) => ({ ...x, workAuthorization: { ...x.workAuthorization, notes: e.target.value } }))} />}</Field>
            </Grid>
          </Section>

          <Section id="preferences" title="Preferences" icon={<SlidersHorizontal className="size-4" />}>
            <Grid>
              <Field label="Target roles">{() => <TagInput label="Target roles" value={p.preferences.targetRoles} onChange={(v) => set((x) => ({ ...x, preferences: { ...x.preferences, targetRoles: v } }))} />}</Field>
              <Field label="Seniority">{() => <TagInput label="Seniority" value={p.preferences.seniority} onChange={(v) => set((x) => ({ ...x, preferences: { ...x.preferences, seniority: v } }))} />}</Field>
              <Field label="Preferred regions" hint="Names used by the location matcher: Remote, Europe, United Arab Emirates, Israel, Middle East, Turkey, Worldwide…">{() => <TagInput label="Preferred regions" value={p.preferences.preferredRegions} onChange={(v) => set((x) => ({ ...x, preferences: { ...x.preferences, preferredRegions: v } }))} />}</Field>
              <Field label="Interests (domains, products)">{() => <TagInput label="Interests" value={p.preferences.interests} onChange={(v) => set((x) => ({ ...x, preferences: { ...x.preferences, interests: v } }))} placeholder="e.g. fintech, edtech, dev tools" />}</Field>
              <Field label="Salary expectation" hint="Minimum and target, with currency.">{(id) => <Input id={id} value={p.preferences.salaryExpectation} onChange={(e) => set((x) => ({ ...x, preferences: { ...x.preferences, salaryExpectation: e.target.value } }))} placeholder="e.g. min €45k, target €55k (EU); AED 18k/month (UAE)" />}</Field>
              <Field label="Notice period">{(id) => <Input id={id} value={p.preferences.noticePeriod} onChange={(e) => set((x) => ({ ...x, preferences: { ...x.preferences, noticePeriod: e.target.value } }))} placeholder="e.g. 1 month" />}</Field>
              <Field label="Earliest start date">{(id) => <Input id={id} value={p.preferences.earliestStart} onChange={(e) => set((x) => ({ ...x, preferences: { ...x.preferences, earliestStart: e.target.value } }))} />}</Field>
              <Field label="Deal-breakers">{() => <TagInput label="Deal-breakers" value={p.preferences.dealBreakers} onChange={(v) => set((x) => ({ ...x, preferences: { ...x.preferences, dealBreakers: v } }))} placeholder="e.g. gambling, defence" />}</Field>
            </Grid>
            <div className="grid gap-4 sm:grid-cols-2">
              <Switch label="Open to remote work" checked={p.preferences.remoteOk} onChange={(v) => set((x) => ({ ...x, preferences: { ...x.preferences, remoteOk: v } }))} />
              <Switch label="Open to relocation" checked={p.preferences.openToRelocation} onChange={(v) => set((x) => ({ ...x, preferences: { ...x.preferences, openToRelocation: v } }))} />
            </div>
            <Field label="Relocation notes">{(id) => <Textarea id={id} rows={2} value={p.preferences.relocationNotes} onChange={(e) => set((x) => ({ ...x, preferences: { ...x.preferences, relocationNotes: e.target.value } }))} placeholder="Where you'd move, whether you need relocation support, timing…" />}</Field>
          </Section>

          <Section
            id="skills"
            title="Skills"
            icon={<Wrench className="size-4" />}
            description="Only list what you can discuss confidently in an interview."
            actions={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => set((x) => ({ ...x, skills: [...x.skills, { category: "New category", items: [] }] }))}>Category</Button>}
          >
            {p.skills.map((g, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[200px_minmax(0,1fr)_auto] sm:items-start">
                <Input aria-label="Category" value={g.category} onChange={(e) => set((x) => ({ ...x, skills: x.skills.map((s, j) => (j === i ? { ...s, category: e.target.value } : s)) }))} />
                <TagInput label={`${g.category} skills`} value={g.items} onChange={(v) => set((x) => ({ ...x, skills: x.skills.map((s, j) => (j === i ? { ...s, items: v } : s)) }))} />
                <Button size="sm" variant="ghost" aria-label="Remove category" onClick={() => set((x) => ({ ...x, skills: x.skills.filter((_, j) => j !== i) }))}><Trash2 className="size-3.5" /></Button>
              </div>
            ))}
          </Section>

          <Section
            id="experience"
            title="Experience"
            icon={<Briefcase className="size-4" />}
            description="Bullets are copied into tailored CVs (rephrased, never inflated). Add real numbers only if they're true."
            actions={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => set((x) => ({ ...x, experience: [{ id: newId("exp"), title: "", company: "", location: "", start: "", end: "", current: false, employmentType: "Full-time", highlights: [], tech: [] }, ...x.experience] }))}>Add role</Button>}
          >
            {p.experience.map((e, i) => {
              const upd = (patch: Partial<typeof e>) => set((x) => ({ ...x, experience: x.experience.map((y, j) => (j === i ? { ...y, ...patch } : y)) }));
              return (
                <div key={e.id} className="space-y-3 rounded-lg border border-border p-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Title">{(id) => <Input id={id} value={e.title} onChange={(ev) => upd({ title: ev.target.value })} />}</Field>
                    <Field label="Company">{(id) => <Input id={id} value={e.company} onChange={(ev) => upd({ company: ev.target.value })} />}</Field>
                    <Field label="Type">{(id) => <Input id={id} value={e.employmentType} onChange={(ev) => upd({ employmentType: ev.target.value })} placeholder="Full-time, Hackathon…" />}</Field>
                    <Field label="Start (YYYY-MM)">{(id) => <Input id={id} value={e.start} onChange={(ev) => upd({ start: ev.target.value })} />}</Field>
                    <Field label="End (YYYY-MM)">{(id) => <Input id={id} value={e.end} disabled={e.current} onChange={(ev) => upd({ end: ev.target.value })} />}</Field>
                    <Field label="Location">{(id) => <Input id={id} value={e.location} onChange={(ev) => upd({ location: ev.target.value })} />}</Field>
                  </div>
                  <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="accent-[var(--accent)]" checked={e.current} onChange={(ev) => upd({ current: ev.target.checked })} />Current role</label>
                  <Field label="Highlights (one per line)">{(id) => <Textarea id={id} rows={Math.min(10, e.highlights.length + 2)} defaultValue={toLines(e.highlights)} onBlur={(ev) => upd({ highlights: fromLines(ev.target.value) })} />}</Field>
                  <Field label="Technologies used">{() => <TagInput label="Technologies" value={e.tech} onChange={(v) => upd({ tech: v })} />}</Field>
                  <div className="flex justify-end"><Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => set((x) => ({ ...x, experience: x.experience.filter((_, j) => j !== i) }))}>Remove</Button></div>
                </div>
              );
            })}
          </Section>

          <Section
            id="projects"
            title="Projects"
            icon={<FolderGit2 className="size-4" />}
            description="Public links make claims verifiable, especially valuable for AI-engineering roles."
            actions={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => set((x) => ({ ...x, projects: [...x.projects, { id: newId("proj"), name: "", context: "", description: "", url: "", tech: [], highlights: [] }] }))}>Add project</Button>}
          >
            {p.projects.map((pr, i) => {
              const upd = (patch: Partial<typeof pr>) => set((x) => ({ ...x, projects: x.projects.map((y, j) => (j === i ? { ...y, ...patch } : y)) }));
              return (
                <div key={pr.id} className="space-y-3 rounded-lg border border-border p-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Name">{(id) => <Input id={id} value={pr.name} onChange={(ev) => upd({ name: ev.target.value })} />}</Field>
                    <Field label="Context">{(id) => <Input id={id} value={pr.context} onChange={(ev) => upd({ context: ev.target.value })} />}</Field>
                    <Field label="URL">{(id) => <Input id={id} type="url" value={pr.url} onChange={(ev) => upd({ url: ev.target.value })} placeholder="https://github.com/…" />}</Field>
                  </div>
                  <Field label="Description">{(id) => <Textarea id={id} rows={2} value={pr.description} onChange={(ev) => upd({ description: ev.target.value })} />}</Field>
                  <Field label="Highlights (one per line)">{(id) => <Textarea id={id} rows={2} defaultValue={toLines(pr.highlights)} onBlur={(ev) => upd({ highlights: fromLines(ev.target.value) })} />}</Field>
                  <Field label="Technologies">{() => <TagInput label="Technologies" value={pr.tech} onChange={(v) => upd({ tech: v })} />}</Field>
                  <div className="flex justify-end"><Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => set((x) => ({ ...x, projects: x.projects.filter((_, j) => j !== i) }))}>Remove</Button></div>
                </div>
              );
            })}
          </Section>

          <Section id="education" title="Education" icon={<GraduationCap className="size-4" />} actions={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => set((x) => ({ ...x, education: [...x.education, { id: newId("edu"), institution: "", degree: "", field: "", start: "", end: "", details: "" }] }))}>Add</Button>}>
            {p.education.map((ed, i) => {
              const upd = (patch: Partial<typeof ed>) => set((x) => ({ ...x, education: x.education.map((y, j) => (j === i ? { ...y, ...patch } : y)) }));
              return (
                <div key={ed.id} className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-3">
                  <Field label="Institution">{(id) => <Input id={id} value={ed.institution} onChange={(ev) => upd({ institution: ev.target.value })} />}</Field>
                  <Field label="Degree">{(id) => <Input id={id} value={ed.degree} onChange={(ev) => upd({ degree: ev.target.value })} />}</Field>
                  <Field label="Field">{(id) => <Input id={id} value={ed.field} onChange={(ev) => upd({ field: ev.target.value })} />}</Field>
                  <Field label="Start">{(id) => <Input id={id} value={ed.start} onChange={(ev) => upd({ start: ev.target.value })} />}</Field>
                  <Field label="End">{(id) => <Input id={id} value={ed.end} onChange={(ev) => upd({ end: ev.target.value })} />}</Field>
                  <div className="flex items-end justify-end"><Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => set((x) => ({ ...x, education: x.education.filter((_, j) => j !== i) }))}>Remove</Button></div>
                  <Field label="Details" className="sm:col-span-3">{(id) => <Textarea id={id} rows={2} value={ed.details} onChange={(ev) => upd({ details: ev.target.value })} />}</Field>
                </div>
              );
            })}
          </Section>

          <Section id="certifications" title="Certifications & achievements" icon={<Award className="size-4" />} actions={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => set((x) => ({ ...x, certifications: [...x.certifications, { id: newId("cert"), name: "", issuer: "", date: "", details: "" }] }))}>Add</Button>}>
            {p.certifications.map((c, i) => {
              const upd = (patch: Partial<typeof c>) => set((x) => ({ ...x, certifications: x.certifications.map((y, j) => (j === i ? { ...y, ...patch } : y)) }));
              return (
                <div key={c.id} className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[1.4fr_1fr_1fr_1.4fr_auto] sm:items-end">
                  <Field label="Name">{(id) => <Input id={id} value={c.name} onChange={(ev) => upd({ name: ev.target.value })} />}</Field>
                  <Field label="Issuer">{(id) => <Input id={id} value={c.issuer} onChange={(ev) => upd({ issuer: ev.target.value })} />}</Field>
                  <Field label="Date">{(id) => <Input id={id} value={c.date} onChange={(ev) => upd({ date: ev.target.value })} />}</Field>
                  <Field label="Details">{(id) => <Input id={id} value={c.details} onChange={(ev) => upd({ details: ev.target.value })} />}</Field>
                  <Button size="sm" variant="ghost" aria-label="Remove certification" onClick={() => set((x) => ({ ...x, certifications: x.certifications.filter((_, j) => j !== i) }))}><Trash2 className="size-3.5" /></Button>
                </div>
              );
            })}
            <Field label="Achievements & awards (one per line)">{(id) => <Textarea id={id} rows={3} defaultValue={toLines(p.achievements)} onBlur={(e) => set((x) => ({ ...x, achievements: fromLines(e.target.value) }))} />}</Field>
          </Section>

          <Section id="languages" title="Languages" icon={<Languages className="size-4" />} actions={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => set((x) => ({ ...x, languages: [...x.languages, { name: "", level: "" }] }))}>Add</Button>}>
            <div className="grid gap-2 sm:grid-cols-2">
              {p.languages.map((l, i) => (
                <div key={i} className="flex gap-2">
                  <Input aria-label="Language" value={l.name} onChange={(e) => set((x) => ({ ...x, languages: x.languages.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) }))} />
                  <Input aria-label="Level" value={l.level} onChange={(e) => set((x) => ({ ...x, languages: x.languages.map((y, j) => (j === i ? { ...y, level: e.target.value } : y)) }))} />
                  <Button size="sm" variant="ghost" aria-label="Remove language" onClick={() => set((x) => ({ ...x, languages: x.languages.filter((_, j) => j !== i) }))}><Trash2 className="size-3.5" /></Button>
                </div>
              ))}
            </div>
          </Section>

          <Section id="writing" title="Writing style" icon={<BookOpen className="size-4" />} description="Drafts imitate your tone so they sound like you, not like a template.">
            <Field label="A paragraph you wrote yourself">{(id) => <Textarea id={id} rows={5} value={p.writingStyle.sample} onChange={(e) => set((x) => ({ ...x, writingStyle: { ...x.writingStyle, sample: e.target.value } }))} placeholder="Paste from a cover letter, LinkedIn About section, or an email you're proud of." />}</Field>
            <Field label="Style guidance">{(id) => <Input id={id} value={p.writingStyle.guidance} onChange={(e) => set((x) => ({ ...x, writingStyle: { ...x.writingStyle, guidance: e.target.value } }))} placeholder="e.g. direct and warm, short sentences, no buzzwords" />}</Field>
          </Section>

          <Section
            id="answers"
            title="Saved answers"
            icon={<MessageSquareQuote className="size-4" />}
            description="Your own approved answers to recurring questions. Drafts reuse your wording."
            actions={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => set((x) => ({ ...x, standardAnswers: [...x.standardAnswers, { id: newId("ans"), question: "", answer: "" }] }))}>Add</Button>}
          >
            {!p.standardAnswers.length && <p className="text-[13px] text-muted">None yet. Good candidates: “Why are you looking to relocate?”, “Tell us about a project you&rsquo;re proud of.”</p>}
            {p.standardAnswers.map((a, i) => (
              <div key={a.id} className="space-y-2 rounded-lg border border-border p-3">
                <div className="flex gap-2">
                  <Input aria-label="Question" value={a.question} onChange={(e) => set((x) => ({ ...x, standardAnswers: x.standardAnswers.map((y, j) => (j === i ? { ...y, question: e.target.value } : y)) }))} placeholder="Question" />
                  <Button size="sm" variant="ghost" aria-label="Remove answer" onClick={() => set((x) => ({ ...x, standardAnswers: x.standardAnswers.filter((_, j) => j !== i) }))}><Trash2 className="size-3.5" /></Button>
                </div>
                <Textarea aria-label="Answer" rows={3} value={a.answer} onChange={(e) => set((x) => ({ ...x, standardAnswers: x.standardAnswers.map((y, j) => (j === i ? { ...y, answer: e.target.value } : y)) }))} />
              </div>
            ))}
          </Section>
        </div>
      </div>

      {dirty && (
        <div className="animate-fade-up fixed inset-x-0 bottom-4 z-30 mx-auto flex w-[min(520px,calc(100%-2rem))] items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-[var(--shadow-lg)]">
          <span className="text-[13px] font-medium">Unsaved changes</span>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" icon={<Undo2 className="size-3.5" />} onClick={() => { setDirty(false); setP(data.profile); }}>Discard</Button>
            <Button size="sm" variant="primary" loading={saving} onClick={() => save()}>Save profile</Button>
          </div>
        </div>
      )}

      <Dialog
        open={importOpen}
        onClose={() => { setImportOpen(false); setImportPreview(null); setImportErr(null); }}
        wide
        title="Import from CV"
        description="Extracts your experience, skills, education and more. Your preferences, work authorization and saved answers are kept. You'll review before anything is saved."
        footer={
          importPreview ? (
            <>
              <Button variant="ghost" onClick={() => setImportPreview(null)}>Back</Button>
              <Button variant="primary" onClick={async () => { await save(importPreview); setImportOpen(false); setImportPreview(null); }}>Replace profile sections</Button>
            </>
          ) : undefined
        }
      >
        {importPreview ? (
          <div className="space-y-3 text-[13px]">
            <Callout tone="info">Found {importPreview.experience.length} roles, {importPreview.skills.reduce((a, s) => a + s.items.length, 0)} skills, {importPreview.projects.length} projects, {importPreview.education.length} education entries, {importPreview.certifications.length} certifications, {importPreview.languages.length} languages.</Callout>
            <ul className="space-y-1">
              {importPreview.experience.map((e) => <li key={e.id}>• <b>{e.title}</b> – {e.company} <span className="text-muted">({e.start} – {e.current ? "present" : e.end})</span></li>)}
            </ul>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void runImport(new FormData(e.currentTarget));
            }}
          >
            <Field label="CV file (.docx, .pdf or .txt)">{(id) => <input id={id} name="file" type="file" accept=".docx,.pdf,.txt" className="block w-full text-[13px] file:mr-3 file:rounded-lg file:border file:border-border file:bg-surface-2 file:px-3 file:py-1.5 file:text-[13px]" />}</Field>
            <Field label="…or paste the text">{(id) => <Textarea id={id} name="text" rows={6} />}</Field>
            {importErr && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger">{importErr}</p>}
            <div className="flex justify-end"><Button type="submit" variant="primary" loading={importing}>Extract</Button></div>
          </form>
        )}
      </Dialog>
    </Page>
  );
}
