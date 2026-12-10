import { analyzeJob } from "./ai/analyze";
import { describeAiError } from "./ai/client";
import { getJob } from "./repo";

// In-process sequential queue for AI analyses: one at a time keeps costs and
// rate limits predictable. State is in memory (fine for a single-user local app).

export interface QueueItem {
  jobId: number;
  title: string;
  company: string;
  state: "queued" | "running" | "done" | "error";
  error?: string;
  finishedAt?: string;
}

interface QueueState {
  items: QueueItem[];
  running: boolean;
}

declare global {
  var __jaQueue: QueueState | undefined;
}

function state(): QueueState {
  globalThis.__jaQueue ??= { items: [], running: false };
  return globalThis.__jaQueue;
}

export function enqueueAnalysis(ids: number[]): QueueItem[] {
  const s = state();
  for (const id of ids) {
    if (s.items.some((i) => i.jobId === id && (i.state === "queued" || i.state === "running"))) continue;
    const job = getJob(id);
    if (!job) continue;
    s.items.push({ jobId: id, title: job.title, company: job.company, state: "queued" });
  }
  void pump();
  return queueStatus();
}

export function queueStatus(): QueueItem[] {
  // Keep the last 30 finished items for display.
  const s = state();
  const active = s.items.filter((i) => i.state === "queued" || i.state === "running");
  const finished = s.items.filter((i) => i.state === "done" || i.state === "error").slice(-30);
  s.items = [...finished, ...active];
  return s.items;
}

export function clearFinished() {
  const s = state();
  s.items = s.items.filter((i) => i.state === "queued" || i.state === "running");
}

async function pump() {
  const s = state();
  if (s.running) return;
  s.running = true;
  try {
    for (;;) {
      const next = s.items.find((i) => i.state === "queued");
      if (!next) break;
      next.state = "running";
      try {
        await analyzeJob(next.jobId);
        next.state = "done";
      } catch (e) {
        next.state = "error";
        next.error = describeAiError(e);
      }
      next.finishedAt = new Date().toISOString();
    }
  } finally {
    s.running = false;
  }
}
