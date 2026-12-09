import type { Signal, TableState } from "@/lib/backend/types";

import { TIMING } from "./engine";

export type Phase = "off" | "disconnected" | "analyzing" | "entering" | "entry" | "waiting";

const STUCK_MS = 150_000;

/** Fim do "Entrando…": 3 s depois de o sinal aparecer, sem comer o tempo de apostar. */
export function enteringEnd(signal: Signal, seenAt?: number): number {
  const created = Date.parse(signal.createdAt);
  const latest = Date.parse(signal.betUntil) - TIMING.minBetShown;
  return Math.max(created + TIMING.entering, Math.min((seenAt ?? created) + TIMING.entering, latest));
}

/** Em que estado o card do robô está agora. `now` já vem no relógio do servidor. */
export function phaseOf(input: {
  robotEnabled: boolean;
  table: TableState | null | undefined;
  signal: Signal | null | undefined;
  now: number;
  /** Quando o sinal chegou ao vivo neste aparelho: o "Entrando…" conta a partir daí. */
  seenAt?: number | undefined;
}): Phase {
  const { robotEnabled, table, signal, now, seenAt } = input;
  if (!robotEnabled) return "off";
  if (!table?.connected || now - Date.parse(table.updatedAt) > TIMING.staleTable) {
    return "disconnected";
  }
  if (!signal || (signal.status !== "pending" && signal.status !== "g1")) return "analyzing";
  const until = Date.parse(signal.betUntil);
  if (signal.status === "pending" && now < enteringEnd(signal, seenAt)) return "entering";
  if (now < until) return "entry";
  return now > until + STUCK_MS ? "analyzing" : "waiting";
}
