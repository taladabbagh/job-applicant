// Polite HTTP client for public job APIs: identifies itself honestly,
// times out, and spaces out requests per host (simple rate limiting).

export const USER_AGENT = "job-applicant/0.1 (personal job-search assistant; single user; low volume)";

const lastHit = new Map<string, number>();
const MIN_GAP_MS = 700;

async function throttle(url: string) {
  const host = new URL(url).host;
  const prev = lastHit.get(host) ?? 0;
  const wait = prev + MIN_GAP_MS - Date.now();
  lastHit.set(host, Math.max(Date.now(), prev + MIN_GAP_MS));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function getJson<T = unknown>(
  url: string,
  init: { headers?: Record<string, string>; timeoutMs?: number } = {},
): Promise<T> {
  await throttle(url);
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...init.headers },
    signal: AbortSignal.timeout(init.timeoutMs ?? 20_000),
    cache: "no-store",
  });
  if (res.status === 429) throw new HttpError(429, `Rate limited by ${new URL(url).host}. Try again later.`);
  if (!res.ok) throw new HttpError(res.status, `${new URL(url).host} responded ${res.status}`);
  return (await res.json()) as T;
}

export async function getText(url: string, timeoutMs = 20_000): Promise<{ text: string; finalUrl: string; contentType: string }> {
  await throttle(url);
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8" },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "follow",
    cache: "no-store",
  });
  if (!res.ok) throw new HttpError(res.status, `${new URL(url).host} responded ${res.status}`);
  return { text: await res.text(), finalUrl: res.url, contentType: res.headers.get("content-type") ?? "" };
}
