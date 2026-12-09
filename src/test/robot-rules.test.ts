import { describe, expect, it } from "vitest";

import { decide, randomRound, settleSignal, type Round } from "@/lib/robot/engine";
import { processRound, type ActiveSignal } from "@/lib/robot/process";

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function rounds(n: number, seed: number): Round[] {
  const rnd = seeded(seed);
  return Array.from({ length: n }, (_, i) =>
    randomRound(`r${i}`, new Date(1_700_000_000_000 + i * 28_000).toISOString(), rnd),
  );
}

const round = (id: string, outcome: Round["outcome"]): Round => ({
  id,
  outcome,
  playerScore: outcome === "banker" ? 4 : 8,
  bankerScore: outcome === "player" ? 4 : 8,
  playerDice: [4, 4],
  bankerDice: [4, 4],
  startedAt: "2026-01-01T00:00:00Z",
  settledAt: "2026-01-01T00:00:24Z",
});

describe("regras do robô", () => {
  it("empate conta sempre como WIN, na entrada e no G1", () => {
    expect(settleSignal("player", 0, "tie")).toBe("win_tie");
    expect(settleSignal("banker", 1, "tie")).toBe("win_tie");
  });

  it("acerto na entrada é WIN e acerto na repetição é WIN no G1", () => {
    expect(settleSignal("player", 0, "player")).toBe("win");
    expect(settleSignal("banker", 1, "banker")).toBe("win_g1");
  });

  it("erro na entrada pede o G1 e erro no G1 é LOSS: não existe G2", () => {
    expect(settleSignal("player", 0, "banker")).toBe("g1");
    expect(settleSignal("player", 1, "banker")).toBe("loss");
  });

  it("nunca manda apostar no empate", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const history = rounds(260, seed);
      for (let end = 60; end <= history.length; end += 3) {
        const d = decide(history.slice(0, end));
        if (d) expect(["player", "banker"]).toContain(d.side);
      }
    }
  });

  it("não força entrada com pouco histórico", () => {
    expect(decide(rounds(20, 3))).toBeNull();
  });

  it("depois do G1 perdido o sinal fecha como LOSS e nenhuma entrada sai na mesma rodada", () => {
    const active: ActiveSignal = {
      id: "s1",
      side: "player",
      gale: 1,
      lastRoundId: "a",
      createdAt: "2026-01-01T00:00:00Z",
    };
    const out = processRound({
      history: [...rounds(200, 5), round("b", "banker")],
      active,
      lastSettled: null,
      live: true,
      canEmit: true,
      now: Date.parse("2026-01-01T00:00:30Z"),
    });
    expect(out.ops).toHaveLength(1);
    expect(out.ops[0]).toMatchObject({ op: "settle", status: "loss" });
    expect(out.active).toBeNull();
  });

  it("não abre entrada com o robô desligado ou em manutenção", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const out = processRound({
        history: rounds(240, seed),
        active: null,
        lastSettled: null,
        live: true,
        canEmit: false,
        now: Date.now(),
      });
      expect(out.ops).toHaveLength(0);
    }
  });
});

import { phaseOf } from "@/lib/robot/phase";
import type { Signal, TableState } from "@/lib/backend/types";

describe("estados do card", () => {
  const t0 = Date.parse("2026-01-01T12:00:00Z");
  const iso = (ms: number) => new Date(t0 + ms).toISOString();
  const table: TableState = { connected: true, playerPct: 44, bankerPct: 48, tiePct: 8, updatedAt: iso(0) };
  const signal: Signal = {
    id: "s",
    robot: "bacbo",
    side: "player",
    gale: 0,
    status: "pending",
    createdAt: iso(0),
    betUntil: iso(12_000),
    settledAt: null,
  };

  it("mesa desligada ou sem notícia vira Mesa desconectada", () => {
    expect(phaseOf({ robotEnabled: true, table: { ...table, connected: false }, signal: null, now: t0 })).toBe("disconnected");
    expect(phaseOf({ robotEnabled: true, table, signal: null, now: t0 + 120_000 })).toBe("disconnected");
    expect(phaseOf({ robotEnabled: true, table: null, signal: null, now: t0 })).toBe("disconnected");
  });

  it("segue Entrando, Entrada confirmada e Aguarde o resultado", () => {
    expect(phaseOf({ robotEnabled: true, table, signal, now: t0 + 1000 })).toBe("entering");
    expect(phaseOf({ robotEnabled: true, table, signal, now: t0 + 5000 })).toBe("entry");
    expect(phaseOf({ robotEnabled: true, table, signal, now: t0 + 13_000 })).toBe("waiting");
  });

  it("o Entrando nunca deixa menos de 4 s para apostar", () => {
    // sinal visto 7 s depois de criado: o Entrando termina no máximo aos 8 s (12 - 4)
    expect(phaseOf({ robotEnabled: true, table, signal, now: t0 + 7500, seenAt: t0 + 7000 })).toBe("entering");
    expect(phaseOf({ robotEnabled: true, table, signal, now: t0 + 8100, seenAt: t0 + 7000 })).toBe("entry");
  });

  it("no G1 volta direto para a entrada, sem Entrando", () => {
    const g1: Signal = { ...signal, status: "g1", gale: 1, createdAt: iso(-30_000), betUntil: iso(10_000) };
    expect(phaseOf({ robotEnabled: true, table, signal: g1, now: t0 + 500 })).toBe("entry");
  });

  it("sinal fechado volta a analisar", () => {
    expect(phaseOf({ robotEnabled: true, table, signal: { ...signal, status: "win" }, now: t0 + 5000 })).toBe("analyzing");
  });
});
