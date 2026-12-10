"use client";

import { useCallback, useEffect, useState } from "react";

export class ClientApiError extends Error {
  constructor(public status: number, message: string, public data: unknown) {
    super(message);
  }
}

export async function api<T = unknown>(url: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const res = await fetch(url, {
    method: init.method ?? (init.body !== undefined || init.form ? "POST" : "GET"),
    headers: init.form ? undefined : init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
    cache: "no-store",
  });
  const isJson = res.headers.get("content-type")?.includes("json");
  const data = isJson ? await res.json() : null;
  if (!res.ok) throw new ClientApiError(res.status, (data as { error?: string })?.error ?? `Request failed (${res.status})`, data);
  return data as T;
}

/** Small data hook: fetch on mount / url change, with reload and optional polling. */
export function useFetch<T>(url: string | null, opts: { poll?: number; keepPrevious?: boolean } = {}) {
  const [state, setState] = useState<{ url: string | null; data: T | null; error: string | null }>({ url: null, data: null, error: null });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    api<T>(url)
      .then((d) => !cancelled && setState({ url, data: d, error: null }))
      .catch((e: Error) => !cancelled && setState((s) => ({ url, data: s.url === url ? s.data : null, error: e.message })));
    return () => {
      cancelled = true;
    };
  }, [url, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!opts.poll || !url) return;
    const t = setInterval(reload, opts.poll);
    return () => clearInterval(t);
  }, [opts.poll, url, reload]);

  const fresh = state.url === url;
  return {
    data: fresh || opts.keepPrevious ? state.data : null,
    error: fresh ? state.error : null,
    loading: !!url && !fresh,
    reload,
    setData: (d: T) => setState({ url, data: d, error: null }),
  };
}
