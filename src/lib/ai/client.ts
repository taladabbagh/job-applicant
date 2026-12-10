import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { z } from "zod";
import { db, nowIso } from "../db";

export const AI_MODEL = process.env.AI_MODEL?.trim() || "claude-opus-5-5";
export const WEB_RESEARCH = process.env.AI_WEB_RESEARCH !== "false";

// Opt into server-side refusal fallbacks (rerun on the model's default fallback).
const BETAS = ["server-side-fallback-2026-07-01"];

export class AiNotConfiguredError extends Error {
  constructor() {
    super("AI is not configured. Set ANTHROPIC_API_KEY in .env.local (or run `ant auth login`) and restart the app.");
  }
}

/** True when the SDK can find credentials: an API key/token or an `ant auth login` profile. */
export function aiConfigured(): boolean {
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return true;
  try {
    const dir = path.join(os.homedir(), ".config", "anthropic");
    return fs.existsSync(dir) && fs.readdirSync(dir).length > 0;
  } catch {
    return false;
  }
}

let client: Anthropic | null = null;
export function ai(): Anthropic {
  if (!aiConfigured()) throw new AiNotConfiguredError();
  client ??= new Anthropic({ maxRetries: 3 });
  return client;
}

export function recordUsage(purpose: string, jobId: number | null, usage: { input_tokens?: number | null; output_tokens?: number | null } | undefined) {
  db()
    .prepare("INSERT INTO ai_usage(at, purpose, job_id, model, input_tokens, output_tokens) VALUES(?,?,?,?,?,?)")
    .run(nowIso(), purpose, jobId, AI_MODEL, usage?.input_tokens ?? 0, usage?.output_tokens ?? 0);
}

export function describeAiError(e: unknown): string {
  if (e instanceof AiNotConfiguredError) return e.message;
  if (e instanceof Anthropic.AuthenticationError) return "Claude rejected the credentials. Check ANTHROPIC_API_KEY.";
  if (e instanceof Anthropic.PermissionDeniedError) return "This API key has no access to the configured model.";
  if (e instanceof Anthropic.RateLimitError) return "Claude rate limit reached. Wait a minute and retry.";
  if (e instanceof Anthropic.BadRequestError) return `Claude rejected the request: ${e.message}`;
  if (e instanceof Anthropic.APIConnectionError) return "Could not reach the Claude API. Check your internet connection.";
  if (e instanceof Anthropic.APIError) return `Claude API error ${e.status}: ${e.message}`;
  return (e as Error)?.message ?? "Unknown AI error";
}

interface StructuredOpts {
  purpose: string;
  jobId?: number | null;
  system: string;
  content: Anthropic.Beta.BetaContentBlockParam[] | string;
  effort?: "low" | "medium" | "high" | "xhigh";
  maxTokens?: number;
}

/** One request, JSON output validated against a Zod schema. */
export async function structured<S extends z.ZodType>(schema: S, o: StructuredOpts): Promise<z.infer<S>> {
  const res = await ai().beta.messages.parse({
    model: AI_MODEL,
    max_tokens: o.maxTokens ?? 16000,
    betas: BETAS,
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: o.effort ?? "high", format: betaZodOutputFormat(schema) },
    system: o.system,
    messages: [{ role: "user", content: o.content }],
  });
  recordUsage(o.purpose, o.jobId ?? null, res.usage);
  if (res.stop_reason === "refusal") throw new Error("Claude declined this request.");
  if (res.stop_reason === "max_tokens") throw new Error("The response was cut off (max tokens). Try again.");
  if (!res.parsed_output) throw new Error("Claude returned output that did not match the expected format.");
  return res.parsed_output as z.infer<S>;
}

export interface WebResearchResult {
  text: string;
  sources: { url: string; title: string; citedText?: string }[];
}

/**
 * Free-form research turn with Anthropic's server-side web search + fetch.
 * Collects every URL the model actually searched, fetched or cited so the UI
 * can show traceable sources.
 */
export async function webResearch(o: { purpose: string; jobId?: number | null; system: string; prompt: string; allowFetchOf?: string[] }): Promise<WebResearchResult> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: o.prompt }];
  const sources = new Map<string, { url: string; title: string; citedText?: string }>();
  const texts: string[] = [];
  let container: string | undefined;

  for (let turn = 0; turn < 5; turn++) {
    const res = await ai().beta.messages.create({
      model: AI_MODEL,
      max_tokens: 16000,
      betas: BETAS,
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium" },
      system: o.system,
      messages,
      ...(container ? { container } : {}),
      tools: [
        { type: "web_search_20260318", name: "web_search", max_uses: 6 },
        { type: "web_fetch_20260318", name: "web_fetch", max_uses: 4, max_content_tokens: 12000 },
      ],
    });
    recordUsage(o.purpose, o.jobId ?? null, res.usage);
    const c = (res as unknown as { container?: { id?: string } | null }).container;
    if (c?.id) container = c.id;

    for (const block of res.content) {
      const b = block as unknown as Record<string, unknown>;
      if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
        for (const r of b.content as Record<string, unknown>[])
          if (r.type === "web_search_result" && typeof r.url === "string")
            if (!sources.has(r.url)) sources.set(r.url, { url: r.url, title: String(r.title ?? r.url) });
      }
      if (b.type === "web_fetch_tool_result" && b.content && typeof b.content === "object") {
        const r = b.content as Record<string, unknown>;
        if (r.type === "web_fetch_result" && typeof r.url === "string") {
          const doc = r.content as { title?: string } | undefined;
          if (!sources.has(r.url)) sources.set(r.url, { url: r.url, title: doc?.title ?? r.url });
        }
      }
      if (b.type === "text" && typeof b.text === "string") {
        texts.push(b.text);
        for (const cit of (b.citations as Record<string, unknown>[] | null | undefined) ?? []) {
          if (typeof cit.url === "string") {
            const prev = sources.get(cit.url);
            sources.set(cit.url, { url: cit.url, title: String(cit.title ?? prev?.title ?? cit.url), citedText: String(cit.cited_text ?? prev?.citedText ?? "") || undefined });
          }
        }
      }
    }
    if (res.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: res.content as Anthropic.Beta.BetaContentBlockParam[] });
      continue;
    }
    if (res.stop_reason === "refusal") throw new Error("Claude declined the research request.");
    break;
  }
  return { text: texts.join("").trim(), sources: [...sources.values()] };
}
