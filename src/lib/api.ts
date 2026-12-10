import { connection } from "next/server";
import { describeAiError } from "./ai/client";

/**
 * Wraps a route handler: marks it request-time (the DB driver is synchronous,
 * so without this Cache Components could try to prerender it), and turns
 * thrown errors into JSON responses the UI can display.
 */
export async function handle(fn: () => Promise<unknown> | unknown, opts: { status?: number } = {}) {
  await connection();
  try {
    const data = await fn();
    if (data instanceof Response) return data;
    return Response.json(data ?? { ok: true }, { status: opts.status ?? 200 });
  } catch (e) {
    const err = e as Error & { status?: number };
    const message = describeAiError(e);
    console.error("[api]", err);
    return Response.json({ error: message }, { status: err.status && err.status >= 400 && err.status < 600 ? err.status : 400 });
  }
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function idFrom(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, "Invalid id");
  return id;
}

export async function body<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new ApiError(400, "Invalid JSON body");
  }
}
