import { createDemoBackend } from "./demo";
import { createSupabaseBackend } from "./supabase";
import type { Backend } from "./types";

const url: string | undefined = import.meta.env["VITE_SUPABASE_URL"];
const key: string | undefined = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];

/** Sem as duas variáveis do Supabase o app roda em modo demonstração (dados só neste navegador). */
export const isDemoMode = !url || !key;

let instance: Backend | undefined;

/** Só chame no navegador (efeitos, cliques, consultas): o backend guarda sessão no aparelho. */
export function getBackend(): Backend {
  if (!instance) {
    instance = url && key ? createSupabaseBackend(url, key) : createDemoBackend();
  }
  return instance;
}

export type * from "./types";
