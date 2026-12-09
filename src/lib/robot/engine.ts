// Motor do robô Bac Bo Tokyo.
// Código puro (sem servidor, sem navegador): é usado pelo worker no servidor,
// e pelos testes.
// Os nomes dos padrões ficam só aqui e no servidor: nunca são enviados ao usuário.

export type Outcome = "player" | "banker" | "tie";
export type Side = "player" | "banker";
export type SignalStatus = "pending" | "g1" | "win" | "win_g1" | "win_tie" | "loss";

export interface Round {
  id: string;
  outcome: Outcome;
  playerScore: number;
  bankerScore: number;
  playerDice: number[];
  bankerDice: number[];
  startedAt: string;
  settledAt: string;
}

export interface Decision {
  side: Side;
  pattern: string;
  score: number;
}

export const ENGINE = {
  /** Rodadas usadas para dar nota aos padrões. */
  backtestWindow: 180,
  /** Peso de cada rodada mais antiga (1 = todas iguais). */
  decay: 0.985,
  /** Nota de partida de um padrão sem histórico (0-1). */
  prior: 0.78,
  priorWeight: 4,
  /** Quantas vezes o padrão precisa ter aparecido para valer. */
  minSamples: 6,
  /** Nota mínima (0-100) para sair uma entrada. */
  minScore: 86,
  /** Um padrão contrário com essa nota ou mais cancela a entrada. */
  conflictScore: 80,
  /** Rodadas mínimas no histórico antes de analisar. */
  minHistory: 40,
  /** Rodadas usadas nas barras Jogador / Empate / Casa. */
  percentWindow: 50,
} as const;

/** Regra do resultado: empate é sempre WIN, G1 no máximo. */
export function settleSignal(side: Side, gale: 0 | 1, outcome: Outcome): SignalStatus {
  if (outcome === "tie") return "win_tie";
  if (outcome === side) return gale === 0 ? "win" : "win_g1";
  return gale === 0 ? "g1" : "loss";
}

export function isWin(status: SignalStatus): boolean {
  return status === "win" || status === "win_g1" || status === "win_tie";
}

const other = (s: Side): Side => (s === "player" ? "banker" : "player");

interface Ctx {
  /** Lados vencedores sem empates, do mais antigo ao mais novo (até 24). */
  seq: Side[];
  /** seq normalizada: "a" = lado da última rodada sem empate, "b" = o outro. */
  norm: string;
  last: Side | undefined;
  lastRound: Round;
  streak: number;
  alternation: number;
}

function buildCtx(rounds: Round[], end: number): Ctx | null {
  const lastRound = rounds[end];
  if (!lastRound) return null;
  const seq: Side[] = [];
  for (let i = end; i >= 0 && seq.length < 24; i--) {
    const r = rounds[i];
    if (!r || r.outcome === "tie") continue;
    seq.unshift(r.outcome);
  }
  const last = seq[seq.length - 1];
  const norm = seq.map((s) => (s === last ? "a" : "b")).join("");
  let streak = 0;
  for (let i = seq.length - 1; i >= 0 && seq[i] === last; i--) streak++;
  let alternation = seq.length > 0 ? 1 : 0;
  for (let i = seq.length - 1; i > 0 && seq[i] !== seq[i - 1]; i--) alternation++;
  return { seq, norm, last, lastRound, streak, alternation };
}

type Detector = (c: Ctx) => Side | null;

const same: Detector = (c) => c.last ?? null;
const flip: Detector = (c) => (c.last ? other(c.last) : null);
const when =
  (cond: (c: Ctx) => boolean, pick: Detector): Detector =>
  (c) =>
    c.last && cond(c) ? pick(c) : null;
const decisiveNow = (c: Ctx) => c.lastRound.outcome !== "tie";
const winnerScore = (r: Round) => Math.max(r.playerScore, r.bankerScore);
const winnerDice = (r: Round) => (r.outcome === "player" ? r.playerDice : r.bankerDice);
const margin = (r: Round) => Math.abs(r.playerScore - r.bankerScore);

function countIn(c: Ctx, n: number): { side: Side; count: number } | null {
  if (c.seq.length < n) return null;
  const tail = c.seq.slice(-n);
  const p = tail.filter((s) => s === "player").length;
  return p >= n - p ? { side: "player", count: p } : { side: "banker", count: n - p };
}

export const PATTERNS: { id: string; detect: Detector }[] = [
  { id: "xadrez", detect: when((c) => c.alternation >= 3 && c.alternation <= 4, flip) },
  { id: "quebra-xadrez", detect: when((c) => c.alternation >= 5, same) },
  { id: "surf", detect: when((c) => c.streak >= 3 && c.streak <= 4, same) },
  { id: "quebra-surf", detect: when((c) => c.streak >= 5, flip) },
  { id: "parzinho", detect: when((c) => /aabba$/.test(c.norm), same) },
  { id: "parzinho-virada", detect: when((c) => /(^|a)bbaa$/.test(c.norm), flip) },
  { id: "trinca", detect: when((c) => /bbbaa$/.test(c.norm) && c.streak === 2, same) },
  { id: "trinca-virada", detect: when((c) => /(^|a)bbbaaa$/.test(c.norm), flip) },
  { id: "3-1-3", detect: when((c) => /aaabaa$/.test(c.norm), same) },
  { id: "2-1-2", detect: when((c) => /(^|b)aaba$/.test(c.norm), same) },
  { id: "rampa", detect: when((c) => /(^|b)abbaa$/.test(c.norm), same) },
  {
    id: "espelho",
    detect: (c) => {
      const [x, y, z, z2, y2] = c.seq.slice(-5);
      if (!x || !y || !z || !z2 || !y2) return null;
      if (z !== z2 || y !== y2 || (x === y && y === z)) return null;
      return x;
    },
  },
  { id: "pos-empate", detect: when((c) => c.lastRound.outcome === "tie", same) },
  { id: "soma-alta", detect: when((c) => decisiveNow(c) && winnerScore(c.lastRound) >= 10, same) },
  { id: "soma-baixa", detect: when((c) => decisiveNow(c) && winnerScore(c.lastRound) <= 6, flip) },
  { id: "diferenca-larga", detect: when((c) => decisiveNow(c) && margin(c.lastRound) >= 5, same) },
  { id: "diferenca-curta", detect: when((c) => decisiveNow(c) && margin(c.lastRound) === 1, flip) },
  {
    id: "dados-gemeos",
    detect: when((c) => {
      if (!decisiveNow(c)) return false;
      const d = winnerDice(c.lastRound);
      return d.length === 2 && d[0] === d[1];
    }, same),
  },
  {
    id: "dominancia",
    detect: (c) => {
      const r = countIn(c, 12);
      return r && r.count >= 8 && r.count <= 9 ? r.side : null;
    },
  },
  {
    id: "retorno-media",
    detect: (c) => {
      const r = countIn(c, 20);
      return r && r.count >= 14 ? other(r.side) : null;
    },
  },
];

/** Nota (0-100) de cada padrão pelo quanto pagou nas rodadas recentes, com G1 e empate = WIN. */
export function scorePatterns(rounds: Round[]): Map<string, { score: number; samples: number }> {
  const n = rounds.length;
  const start = Math.max(0, n - ENGINE.backtestWindow);
  const acc = new Map<string, { w: number; wins: number; samples: number }>();
  for (const p of PATTERNS) acc.set(p.id, { w: 0, wins: 0, samples: 0 });

  for (let i = start + 12; i < n - 1; i++) {
    const ctx = buildCtx(rounds, i);
    const first = rounds[i + 1];
    if (!ctx || !first) continue;
    for (const p of PATTERNS) {
      const side = p.detect(ctx);
      if (!side) continue;
      let result = settleSignal(side, 0, first.outcome);
      if (result === "g1") {
        const second = rounds[i + 2];
        if (!second) continue;
        result = settleSignal(side, 1, second.outcome);
      }
      const a = acc.get(p.id);
      if (!a) continue;
      const weight = Math.pow(ENGINE.decay, n - 1 - i);
      a.w += weight;
      a.samples += 1;
      if (isWin(result)) a.wins += weight;
    }
  }

  const out = new Map<string, { score: number; samples: number }>();
  for (const [id, a] of acc) {
    const score = ((a.wins + ENGINE.prior * ENGINE.priorWeight) / (a.w + ENGINE.priorWeight)) * 100;
    out.set(id, { score, samples: a.samples });
  }
  return out;
}

/**
 * Decide se há entrada agora. Só sai quando o melhor padrão ativo passa da nota mínima
 * e nenhum padrão forte aponta para o lado contrário. Nunca devolve empate.
 */
export function decide(rounds: Round[]): Decision | null {
  if (rounds.length < ENGINE.minHistory) return null;
  const ctx = buildCtx(rounds, rounds.length - 1);
  if (!ctx) return null;
  const scores = scorePatterns(rounds);

  const active: Decision[] = [];
  for (const p of PATTERNS) {
    const side = p.detect(ctx);
    const s = scores.get(p.id);
    if (!side || !s || s.samples < ENGINE.minSamples) continue;
    active.push({ side, pattern: p.id, score: s.score });
  }
  active.sort((a, b) => b.score - a.score);
  const best = active[0];
  if (!best || best.score < ENGINE.minScore) return null;
  const conflict = active.some((d) => d.side !== best.side && d.score >= ENGINE.conflictScore);
  if (conflict) return null;
  return best;
}

/** Percentuais das barras Jogador / Empate / Casa nas rodadas recentes. */
export function tablePercents(rounds: Round[]): { player: number; banker: number; tie: number } {
  const tail = rounds.slice(-ENGINE.percentWindow);
  if (tail.length === 0) return { player: 0, banker: 0, tie: 0 };
  const count = (o: Outcome) => tail.filter((r) => r.outcome === o).length;
  const tie = Math.round((count("tie") / tail.length) * 100);
  const player = Math.round((count("player") / tail.length) * 100);
  return { player, tie, banker: Math.max(0, 100 - player - tie) };
}

/** Converte uma rodada da LynxMetrics para o formato do motor. */
export function fromLynx(raw: unknown): Round | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as {
    id?: unknown;
    outcome?: unknown;
    startedAt?: unknown;
    settledAt?: unknown;
    data?: {
      player?: { dice?: unknown; score?: unknown };
      banker?: { dice?: unknown; score?: unknown };
    };
  };
  const outcome = r.outcome;
  if (typeof r.id !== "string") return null;
  if (outcome !== "player" && outcome !== "banker" && outcome !== "tie") return null;
  const dice = (v: unknown): number[] =>
    Array.isArray(v) ? v.filter((x): x is number => typeof x === "number") : [];
  const num = (v: unknown, fallback: number[]) =>
    typeof v === "number" ? v : fallback.reduce((a, b) => a + b, 0);
  const pd = dice(r.data?.player?.dice);
  const bd = dice(r.data?.banker?.dice);
  const settledAt = typeof r.settledAt === "string" ? r.settledAt : new Date().toISOString();
  return {
    id: r.id,
    outcome,
    playerDice: pd,
    bankerDice: bd,
    playerScore: num(r.data?.player?.score, pd),
    bankerScore: num(r.data?.banker?.score, bd),
    startedAt: typeof r.startedAt === "string" ? r.startedAt : settledAt,
    settledAt,
  };
}

/** Rodada aleatória com dados de verdade (usada só nos testes). */
export function randomRound(id: string, settledAt: string, rnd: () => number = Math.random): Round {
  const die = () => 1 + Math.floor(rnd() * 6);
  const playerDice = [die(), die()];
  const bankerDice = [die(), die()];
  const playerScore = playerDice.reduce((a, b) => a + b, 0);
  const bankerScore = bankerDice.reduce((a, b) => a + b, 0);
  const outcome: Outcome =
    playerScore === bankerScore ? "tie" : playerScore > bankerScore ? "player" : "banker";
  return {
    id,
    outcome,
    playerDice,
    bankerDice,
    playerScore,
    bankerScore,
    startedAt: settledAt,
    settledAt,
  };
}

/** Tempos do card (ms). */
export const TIMING = {
  /** "Entrando…" antes de confirmar a entrada. */
  entering: 3000,
  /** Tempo mínimo de barra de aposta que sobra depois do "Entrando…". */
  minBetShown: 4000,
  /** Janela do sinal contada a partir do fim da rodada anterior. */
  betWindow: 15500,
  minBet: 7000,
  maxBet: 14000,
  /** Sem notícia da mesa por este tempo = "Mesa desconectada". */
  staleTable: 90000,
} as const;

export function betUntil(prevSettledAt: string, now: number): number {
  const target = Date.parse(prevSettledAt) + TIMING.betWindow;
  const safe = Number.isFinite(target) ? target : now + TIMING.maxBet;
  return Math.min(now + TIMING.maxBet, Math.max(now + TIMING.minBet, safe));
}
