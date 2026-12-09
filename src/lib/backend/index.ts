import { createSupabaseBackend } from "./supabase";
import type { Backend } from "./types";

const url: string | undefined = import.meta.env["VITE_SUPABASE_URL"];
const key: string | undefined = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"];

/** Falso enquanto as duas variáveis do Supabase não existem: o app mostra "Conexão pendente". */
export const isConfigured = !!url && !!key;

let instance: Backend | undefined;

/** Só chame no navegador (efeitos, cliques, consultas) e só quando isConfigured for verdadeiro. */
export function getBackend(): Backend {
  if (!url || !key) throw new Error("Supabase ainda não foi conectado.");
  instance ??= createSupabaseBackend(url, key);
  return instance;
}

export type * from "./types";
