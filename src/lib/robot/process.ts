// O que acontece quando uma rodada nova chega: fecha o sinal aberto e,
// se for o caso, abre um novo. Mesmo código no servidor e no modo demonstração.
import {
  betUntil,
  decide,
  settleSignal,
  type Round,
  type Side,
  type SignalStatus,
} from "./engine";

export interface ActiveSignal {
  id: string;
  side: Side;
  gale: 0 | 1;
  lastRoundId: string;
  createdAt: string;
}

export type Op =
  | { op: "settle"; id: string; status: SignalStatus; gale: 0 | 1; betMs: number; roundId: string }
  | { op: "new"; side: Side; betMs: number; pattern: string; score: number; roundId: string }
  | { op: "drop"; id: string };

export interface LastSettled {
  status: SignalStatus;
  settledAt: string;
}

export interface ProcessInput {
  /** Histórico com a rodada nova no fim. */
  history: Round[];
  active: ActiveSignal | null;
  lastSettled: LastSettled | null;
  /** A rodada acabou de sair (dá tempo de apostar na próxima). */
  live: boolean;
  /** Robô ligado e plataforma fora de manutenção. */
  canEmit: boolean;
  now: number;
}

const LOSS_PAUSE_MS = 60_000;

export function processRound(input: ProcessInput): {
  ops: Op[];
  active: ActiveSignal | null;
  lastSettled: LastSettled | null;
} {
  const { history, live, canEmit, now } = input;
  let { active, lastSettled } = input;
  const round = history[history.length - 1];
  const ops: Op[] = [];
  if (!round) return { ops, active, lastSettled };

  if (active) {
    if (round.id === active.lastRoundId) return { ops, active, lastSettled };
    const status = settleSignal(active.side, active.gale, round.outcome);
    const betMs = Math.max(0, betUntil(round.settledAt, now) - now);
    if (status === "g1") {
      ops.push({ op: "settle", id: active.id, status, gale: 1, betMs, roundId: round.id });
      active = { ...active, gale: 1, lastRoundId: round.id };
    } else {
      ops.push({ op: "settle", id: active.id, status, gale: active.gale, betMs: 0, roundId: round.id });
      lastSettled = { status, settledAt: new Date(now).toISOString() };
      active = null;
    }
    // Depois de fechar um sinal o robô volta a analisar: nada de entrada na mesma rodada.
    return { ops, active, lastSettled };
  }

  if (!live || !canEmit) return { ops, active, lastSettled };
  if (
    lastSettled?.status === "loss" &&
    now - Date.parse(lastSettled.settledAt) < LOSS_PAUSE_MS
  ) {
    return { ops, active, lastSettled };
  }

  const decision = decide(history);
  if (decision) {
    ops.push({
      op: "new",
      side: decision.side,
      betMs: betUntil(round.settledAt, now) - now,
      pattern: decision.pattern,
      score: Math.round(decision.score * 10) / 10,
      roundId: round.id,
    });
  }
  return { ops, active, lastSettled };
}
