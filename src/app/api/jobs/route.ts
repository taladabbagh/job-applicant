import type { NextRequest } from "next/server";
import { handle } from "@/lib/api";
import { getProfile, listJobs, rescoreStale } from "@/lib/repo";

export async function GET(req: NextRequest) {
  return handle(() => {
    rescoreStale(getProfile());
    const p = req.nextUrl.searchParams;
    const list = (k: string) => p.get(k)?.split(",").filter(Boolean);
    return listJobs({
      q: p.get("q") ?? undefined,
      status: list("status"),
      source: list("source"),
      arrangement: list("arrangement"),
      minScore: p.get("minScore") ? Number(p.get("minScore")) : undefined,
      starred: p.get("starred") === "1",
      includeDismissed: p.get("includeDismissed") === "1",
      sort: (p.get("sort") as "best" | "newest" | "company" | "ai") ?? "best",
      limit: p.get("limit") ? Number(p.get("limit")) : 1000,
    });
  });
}
