import fs from "node:fs";
import type { BrowserContext, Frame, Page } from "playwright-core";
import { BROWSER_PROFILE_DIR } from "./db";
import { writeJobDocuments } from "./documents";
import type { Profile } from "./profile-schema";
import { addEvent, getJob, getMaterials, getProfile } from "./repo";
import { normalize } from "./text";
import type { Materials } from "./types";

/*
 * Browser assistant: opens the employer's application page in YOUR installed
 * Chrome/Edge and pre-fills what it safely can.
 *
 * Hard guarantees (enforced by construction, not by configuration):
 *  - It never clicks anything. The only page interactions are `fill()` on
 *    empty text fields and `setInputFiles()` on CV/cover-letter upload inputs.
 *    It therefore cannot press Submit/Apply, accept terms, or navigate flows.
 *  - It never touches checkboxes, radio buttons or dropdowns. Those carry
 *    consent, legal declarations, work-authorization and EEO answers, which
 *    must be yours.
 *  - It stops when a CAPTCHA / bot challenge is present and never tries to
 *    solve or bypass it.
 *  - It only fills empty fields; anything you typed is left alone.
 */

export interface FillReport {
  url: string;
  title: string;
  filled: { label: string; value: string }[];
  uploaded: { label: string; file: string }[];
  needsYou: { label: string; reason: string }[];
  captcha: boolean;
  blocked: string | null;
  noForm: boolean;
  at: string;
}

declare global {
  var __jaBrowser: { context: BrowserContext; pages: Map<number, Page> } | undefined;
}

async function getContext(): Promise<BrowserContext> {
  const existing = globalThis.__jaBrowser;
  if (existing) {
    try {
      existing.context.pages(); // throws if closed
      if (existing.context.browser()?.isConnected() !== false) return existing.context;
    } catch {
      /* relaunch */
    }
  }
  const { chromium } = await import("playwright-core");
  fs.mkdirSync(BROWSER_PROFILE_DIR, { recursive: true });
  const channel = process.env.BROWSER_CHANNEL || "chrome";
  let context: BrowserContext;
  try {
    // A persistent profile keeps your logins (e.g. LinkedIn, Workday) between sessions.
    context = await chromium.launchPersistentContext(BROWSER_PROFILE_DIR, { channel, headless: false, viewport: null, args: ["--start-maximized"] });
  } catch (e) {
    const fallback = channel === "chrome" ? "msedge" : "chrome";
    try {
      context = await chromium.launchPersistentContext(BROWSER_PROFILE_DIR, { channel: fallback, headless: false, viewport: null });
    } catch {
      throw new Error(`Could not start ${channel} or ${fallback}. Install Google Chrome or Microsoft Edge, or set BROWSER_CHANNEL. (${(e as Error).message})`);
    }
  }
  context.on("close", () => {
    globalThis.__jaBrowser = undefined;
  });
  globalThis.__jaBrowser = { context, pages: new Map() };
  return context;
}

const CAPTCHA_SELECTORS = [
  'iframe[src*="recaptcha"]', 'iframe[src*="hcaptcha"]', 'iframe[src*="challenges.cloudflare.com"]',
  ".g-recaptcha", ".h-captcha", "#cf-challenge-running", "#challenge-form", '[class*="captcha" i]', "#px-captcha",
];

async function detectCaptcha(page: Page): Promise<{ present: boolean; blocking: boolean }> {
  for (const sel of CAPTCHA_SELECTORS) {
    if (await page.locator(sel).count().catch(() => 0)) {
      const title = (await page.title().catch(() => "")).toLowerCase();
      const blocking = /just a moment|attention required|verify you are human|access denied|are you a robot/.test(title);
      return { present: true, blocking };
    }
  }
  const title = (await page.title().catch(() => "")).toLowerCase();
  if (/just a moment|attention required|verify you are human|are you a robot/.test(title)) return { present: true, blocking: true };
  return { present: false, blocking: false };
}

interface FieldInfo {
  id: string;
  kind: "text" | "textarea" | "file" | "choice" | "other";
  type: string;
  label: string;
  empty: boolean;
  required: boolean;
}

/** Runs inside the page: tags each visible form control and reads its human label. */
function collectFields(): FieldInfo[] {
  const out: FieldInfo[] = [];
  const els = Array.from(document.querySelectorAll("input, textarea, select")) as (HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement)[];
  let n = 0;
  const labelOf = (el: HTMLElement): string => {
    const id = el.getAttribute("id");
    const parts: string[] = [];
    if (id) {
      const l = document.querySelector(`label[for="${CSS.escape(id)}"]`);
      if (l) parts.push(l.textContent ?? "");
    }
    const aria = el.getAttribute("aria-label");
    if (aria) parts.push(aria);
    const by = el.getAttribute("aria-labelledby");
    if (by) by.split(" ").forEach((x) => parts.push(document.getElementById(x)?.textContent ?? ""));
    const wrap = el.closest("label");
    if (wrap) parts.push(wrap.textContent ?? "");
    if (!parts.join("").trim()) {
      // nearest field container text (common in ATS markup)
      const box = el.closest('[class*="field" i], [class*="question" i], fieldset, li, .form-group, div');
      const legend = box?.querySelector("label, legend, h3, h4, p, span");
      if (legend) parts.push(legend.textContent ?? "");
    }
    parts.push(el.getAttribute("placeholder") ?? "", el.getAttribute("name") ?? "");
    return parts.map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean).join(" · ").slice(0, 240);
  };
  for (const el of els) {
    const type = (el.getAttribute("type") ?? el.tagName).toLowerCase();
    if (["hidden", "submit", "button", "reset", "image", "search"].includes(type)) continue;
    const style = window.getComputedStyle(el);
    const visible = type === "file" || (el.offsetParent !== null && style.visibility !== "hidden" && style.display !== "none");
    if (!visible) continue;
    const id = `ja-${n++}`;
    el.setAttribute("data-ja-id", id);
    const kind: FieldInfo["kind"] =
      el.tagName === "TEXTAREA" ? "textarea"
        : el.tagName === "SELECT" || type === "checkbox" || type === "radio" ? "choice"
          : type === "file" ? "file"
            : ["text", "email", "tel", "url", "number", "input"].includes(type) ? "text" : "other";
    const value = (el as HTMLInputElement).value ?? "";
    out.push({ id, kind, type, label: labelOf(el), empty: !value.trim(), required: el.hasAttribute("required") || el.getAttribute("aria-required") === "true" });
  }
  return out;
}

const NEVER_FILL = /\b(gender|sex|pronoun|race|ethnic|veteran|disabilit|sexual orientation|religio|date of birth|birth ?date|age\b|ssn|social security|national id|passport|criminal|convict|signature|sign here|i certify|declar|attest|acknowledg|agree|consent|terms|privacy|gdpr)\b/i;
const NEEDS_DECISION = /\b(authori[sz]ed to work|work authori[sz]ation|right to work|sponsor|visa|citizen|relocat|security clearance|reference|referr|how did you hear|start date|notice period|salary|compensation|expected pay|desired pay)\b/i;

function splitName(full: string) {
  const parts = full.trim().split(/\s+/);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

function valueFor(label: string, p: Profile, m: Materials | null): string | null {
  const l = label.toLowerCase();
  const link = (re: RegExp) => p.basics.links.find((x) => re.test(x.label) || re.test(x.url))?.url ?? null;
  const { first, last } = splitName(p.basics.fullName);
  if (/\b(first|given)[ _-]?name\b|\bfname\b/.test(l)) return first;
  if (/\b(last|family|sur)[ _-]?name\b|\blname\b/.test(l)) return last;
  if (/\b(full[ _-]?name|your name|^name\b|candidate name)\b/.test(l) && !/company|employer|reference/.test(l)) return p.basics.fullName;
  if (/e-?mail/.test(l)) return p.basics.email;
  if (/\b(phone|mobile|telephone|tel)\b/.test(l)) return p.basics.phone;
  if (/linkedin/.test(l)) return link(/linkedin/i);
  if (/github/.test(l)) return link(/github/i);
  if (/\b(portfolio|website|personal site|homepage)\b/.test(l)) return link(/portfolio|website|site/i) ?? link(/github/i);
  if (/\b(current (company|employer)|present employer)\b/.test(l)) return p.experience.find((e) => e.current)?.company ?? null;
  if (/\b(current (title|role|position)|job title)\b/.test(l)) return p.experience.find((e) => e.current)?.title ?? null;
  if (/\b(city|location|where are you (based|located)|current location|address)\b/.test(l) && !/relocat|willing/.test(l)) return p.basics.location || null;
  if (/cover letter/.test(l) && m?.coverLetter.recommended && m.coverLetter.text) return m.coverLetter.text;
  return null;
}

function answerFor(label: string, m: Materials | null): string | null {
  if (!m) return null;
  const words = new Set(normalize(label).split(" ").filter((w) => w.length > 3));
  if (words.size < 2) return null;
  let best: { score: number; answer: string } | null = null;
  for (const a of m.answers) {
    if (a.needsYourInput || !a.answer.trim()) continue;
    const q = normalize(a.question).split(" ").filter((w) => w.length > 3);
    const overlap = q.filter((w) => words.has(w)).length / Math.max(q.length, 1);
    if (overlap >= 0.5 && (!best || overlap > best.score)) best = { score: overlap, answer: a.answer };
  }
  return best?.answer ?? null;
}

async function fillFrame(frame: Frame, profile: Profile, m: Materials | null, docs: { cv: string; coverLetter: string | null }, report: FillReport) {
  const fields = await frame.evaluate(collectFields).catch(() => [] as FieldInfo[]);
  for (const f of fields) {
    const label = f.label || "(unlabelled field)";
    const loc = frame.locator(`[data-ja-id="${f.id}"]`);
    try {
      if (f.kind === "file") {
        if (/cover/i.test(label)) {
          if (docs.coverLetter) {
            await loc.setInputFiles(docs.coverLetter);
            report.uploaded.push({ label, file: docs.coverLetter.split(/[\\/]/).pop()! });
          } else report.needsYou.push({ label, reason: "Cover letter upload: none approved for this job." });
        } else if (/resume|cv|curriculum/i.test(label) || fields.filter((x) => x.kind === "file").length === 1) {
          await loc.setInputFiles(docs.cv);
          report.uploaded.push({ label, file: docs.cv.split(/[\\/]/).pop()! });
        } else report.needsYou.push({ label, reason: "File upload: choose the right document yourself." });
        continue;
      }
      if (f.kind === "choice") {
        if (f.required || NEEDS_DECISION.test(label) || NEVER_FILL.test(label))
          report.needsYou.push({ label, reason: NEVER_FILL.test(label) ? "Consent, legal or personal declaration: only you can answer." : "Selection required: your decision." });
        continue;
      }
      if (f.kind !== "text" && f.kind !== "textarea") continue;
      if (!f.empty) continue;
      if (NEVER_FILL.test(label)) {
        report.needsYou.push({ label, reason: "Legal / personal declaration: left for you." });
        continue;
      }
      const value = valueFor(label, profile, m) ?? (f.kind === "textarea" || label.length > 25 ? answerFor(label, m) : null);
      if (value && !NEEDS_DECISION.test(label)) {
        await loc.fill(value);
        report.filled.push({ label, value: value.length > 80 ? `${value.slice(0, 77)}…` : value });
      } else if (value && NEEDS_DECISION.test(label)) {
        report.needsYou.push({ label, reason: `Decision field. Suggested answer (not filled): ${value.slice(0, 140)}` });
      } else if (f.required || f.kind === "textarea" || NEEDS_DECISION.test(label)) {
        report.needsYou.push({ label, reason: NEEDS_DECISION.test(label) ? "Eligibility/salary/notice answer: confirm and type it yourself." : "No approved answer for this question." });
      }
    } catch (e) {
      report.needsYou.push({ label, reason: `Could not fill automatically (${(e as Error).message.split("\n")[0].slice(0, 80)}).` });
    }
  }
  if (fields.length) {
    await frame
      .evaluate(
        ({ filled, needs }) => {
          for (const el of Array.from(document.querySelectorAll("[data-ja-id]")) as HTMLElement[]) {
            const label = el.getAttribute("data-ja-id");
            if (filled.includes(label!)) el.style.outline = "2px solid #10b981";
            else if (needs.includes(label!)) el.style.outline = "2px solid #f59e0b";
          }
        },
        {
          filled: fields.filter((f) => report.filled.some((x) => x.label === (f.label || "(unlabelled field)")) || report.uploaded.some((x) => x.label === (f.label || "(unlabelled field)"))).map((f) => f.id),
          needs: fields.filter((f) => report.needsYou.some((x) => x.label === (f.label || "(unlabelled field)"))).map((f) => f.id),
        },
      )
      .catch(() => undefined);
  }
  return fields.filter((f) => f.kind !== "other").length;
}

async function injectBanner(page: Page, report: FillReport) {
  await page
    .evaluate((r) => {
      document.getElementById("ja-banner")?.remove();
      const d = document.createElement("div");
      d.id = "ja-banner";
      d.setAttribute("role", "status");
      d.style.cssText =
        "position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:360px;background:#0f172a;color:#f8fafc;font:13px/1.45 system-ui,sans-serif;padding:14px 16px;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.35)";
      d.innerHTML = `<div style="font-weight:600;margin-bottom:4px">Job Applicant pre-filled this form</div>
        <div><span style="color:#34d399">●</span> ${r.filled} filled · ${r.uploaded} uploaded &nbsp; <span style="color:#fbbf24">●</span> ${r.needs} need you</div>
        <div style="margin-top:6px;color:#cbd5e1">Review every field. Answer the amber ones yourself. <b>Nothing has been submitted. You submit it yourself.</b></div>
        <button style="margin-top:8px;background:#334155;color:#fff;border:0;border-radius:6px;padding:4px 10px;cursor:pointer" onclick="this.parentElement.remove()">Dismiss</button>`;
      document.body.appendChild(d);
    }, { filled: report.filled.length, uploaded: report.uploaded.length, needs: report.needsYou.length })
    .catch(() => undefined);
}

async function prepareDocs(jobId: number) {
  const job = getJob(jobId);
  if (!job) throw new Error("Job not found");
  const m = getMaterials(jobId);
  if (!m || !m.approved) throw new Error("Approve the application materials first. The assistant only uploads documents you approved.");
  const profile = getProfile();
  const docs = await writeJobDocuments(m, profile, job);
  return { job, m, profile, docs };
}

async function fillPage(page: Page, jobId: number, ctx: Awaited<ReturnType<typeof prepareDocs>>): Promise<FillReport> {
  const report: FillReport = { url: page.url(), title: await page.title().catch(() => ""), filled: [], uploaded: [], needsYou: [], captcha: false, blocked: null, noForm: false, at: new Date().toISOString() };
  const captcha = await detectCaptcha(page);
  report.captcha = captcha.present;
  if (captcha.blocking) {
    report.blocked = "A bot-protection / CAPTCHA page is shown. Complete it yourself in the browser, then press “Fill current page”. The assistant will not try to bypass it.";
    return report;
  }
  let controls = 0;
  for (const frame of page.frames()) controls += await fillFrame(frame, ctx.profile, ctx.m, ctx.docs, report);
  report.noForm = controls === 0;
  await injectBanner(page, report);
  addEvent(jobId, "browser", `Browser assistant: ${report.filled.length} filled, ${report.uploaded.length} uploaded, ${report.needsYou.length} need you${report.captcha ? ", CAPTCHA present" : ""}.`);
  return report;
}

/** Opens the apply page in a new tab and pre-fills it. */
export async function openAndFill(jobId: number): Promise<FillReport> {
  const ctx = await prepareDocs(jobId);
  const target = ctx.job.applyUrl ?? ctx.job.url;
  if (!/^https?:/.test(target)) throw new Error("This job has no application URL. Add one on the job page first.");
  const context = await getContext();
  const page = await context.newPage();
  globalThis.__jaBrowser?.pages.set(jobId, page);
  await page.goto(target, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => undefined);
  await page.bringToFront();
  const report = await fillPage(page, jobId, ctx);
  if (report.noForm && !report.blocked)
    report.blocked = "No form fields on this page yet. If there is an “Apply” button, click it yourself, then press “Fill current page”.";
  return report;
}

/** Re-runs the fill on the tab already open for this job (e.g. after you clicked “Apply”). */
export async function fillCurrentPage(jobId: number): Promise<FillReport> {
  const ctx = await prepareDocs(jobId);
  const page = globalThis.__jaBrowser?.pages.get(jobId);
  if (!page || page.isClosed()) return openAndFill(jobId);
  await page.bringToFront();
  return fillPage(page, jobId, ctx);
}

export function browserOpen(): boolean {
  return !!globalThis.__jaBrowser;
}
