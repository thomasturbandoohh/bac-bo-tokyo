// Conversa com a mesa (LynxMetrics, Bac Bo Live) e com o Supabase a partir do servidor.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { fromLynx, type Round } from "./engine";

const BASE = "https://api.lynxmetrics.com/v1/bacbo-live";

function env(name: string): string | undefined {
  const fromBuild = (import.meta.env as Record<string, string | undefined>)[name];
  return fromBuild ?? process.env[name];
}

export function serverSupabase(token?: string): SupabaseClient | null {
  const url = env("VITE_SUPABASE_URL") ?? process.env["SUPABASE_URL"];
  const key = env("VITE_SUPABASE_PUBLISHABLE_KEY") ?? process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(token ? { global: { headers: { Authorization: `Bearer ${token}` } } } : {}),
  });
}

export interface LatestResult {
  status: number;
  round: Round | null;
}

export async function lynxLatest(
  key: string,
  opts: { wait?: number; after?: string | undefined } = {},
): Promise<LatestResult> {
  const url = new URL(`${BASE}/latest`);
  if (opts.wait && opts.after) {
    url.searchParams.set("wait", String(opts.wait));
    url.searchParams.set("after", opts.after);
  }
  const res = await fetch(url, {
    headers: { "x-api-key": key, accept: "application/json" },
    signal: AbortSignal.timeout(((opts.wait ?? 0) + 6) * 1000),
  });
  if (res.status !== 200) return { status: res.status, round: null };
  const body = (await res.json()) as { data?: unknown };
  return { status: 200, round: fromLynx(body.data) };
}

/** Rodadas do histórico. Com `after` vêm da mais antiga para a mais nova; sem ele, o contrário. */
export async function lynxResults(
  key: string,
  params: { limit: number; after?: string },
): Promise<Round[]> {
  const url = new URL(`${BASE}/results`);
  url.searchParams.set("limit", String(params.limit));
  if (params.after) url.searchParams.set("after", params.after);
  const res = await fetch(url, {
    headers: { "x-api-key": key, accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (res.status !== 200) return [];
  const body = (await res.json()) as { data?: unknown };
  const list = Array.isArray(body.data) ? body.data : [];
  return list.map(fromLynx).filter((r): r is Round => r !== null);
}
