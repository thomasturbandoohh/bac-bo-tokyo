// Uma "batida" do robô. O agendador do Supabase chama isto a cada 10 segundos:
// espera a próxima rodada da mesa, marca WIN / G1 / LOSS e decide se sai entrada.
import { tablePercents, type Round, type Side } from "./engine";
import { lynxLatest, lynxResults, serverSupabase } from "./lynx.server";
import { processRound, type ActiveSignal, type LastSettled, type Op } from "./process";

interface DbRound {
  id: string;
  outcome: Round["outcome"];
  player_score: number;
  banker_score: number;
  player_dice: number[];
  banker_dice: number[];
  started_at: string;
  settled_at: string;
}

interface WorkerState {
  enabled: boolean;
  busy?: boolean;
  api_key?: string;
  now?: string;
  last_ok_at?: string | null;
  maintenance?: boolean;
  robot_enabled?: boolean;
  active?: {
    id: string;
    side: Side;
    gale: number;
    created_at: string;
    last_round_id: string;
  } | null;
  last_settled?: { status: LastSettled["status"]; settled_at: string } | null;
  rounds?: DbRound[];
}

const toRound = (r: DbRound): Round => ({
  id: r.id,
  outcome: r.outcome,
  playerScore: r.player_score,
  bankerScore: r.banker_score,
  playerDice: r.player_dice,
  bankerDice: r.banker_dice,
  startedAt: r.started_at,
  settledAt: r.settled_at,
});

const toDb = (r: Round): DbRound => ({
  id: r.id,
  outcome: r.outcome,
  player_score: r.playerScore,
  banker_score: r.bankerScore,
  player_dice: r.playerDice,
  banker_dice: r.bankerDice,
  started_at: r.startedAt,
  settled_at: r.settledAt,
});

const toDbOp = (op: Op) => {
  if (op.op === "settle") {
    return { op: "settle", id: op.id, status: op.status, gale: op.gale, bet_ms: Math.round(op.betMs), round_id: op.roundId };
  }
  if (op.op === "new") {
    return { op: "new", side: op.side, bet_ms: Math.round(op.betMs), pattern: op.pattern, score: op.score, round_id: op.roundId };
  }
  return op;
};

const WAIT_SECONDS = 7;
const MIN_HISTORY = 150;
const MISSED_GAP_MS = 45_000;
const LIVE_MS = 20_000;
const TABLE_SILENT_MS = 180_000;
const STALE_SIGNAL_MS = 6 * 60_000;
const GRACE_MS = 45_000;

export async function runTick(secret: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const sb = serverSupabase();
  if (!sb) return { status: 503, body: { error: "not_configured" } };

  const { data, error } = await sb.rpc("worker_state", { _secret: secret });
  if (error) return { status: 401, body: { error: "unauthorized" } };
  const st = data as WorkerState;
  if (!st.enabled || st.busy || !st.api_key) return { status: 200, body: { skipped: true } };

  const key = st.api_key;
  const dbNow = st.now ? Date.parse(st.now) : Date.now();
  // Relógio do banco: é o mesmo que carimba os sinais.
  const offset = dbNow - Date.now();
  const now = () => Date.now() + offset;
  const recentlyOk = !!st.last_ok_at && dbNow - Date.parse(st.last_ok_at) < GRACE_MS;

  const apply = async (payload: Record<string, unknown>) => {
    await sb.rpc("worker_apply", { _secret: secret, _p: payload });
  };

  try {
    const history = (st.rounds ?? []).map(toRound);
    const known = new Set(history.map((r) => r.id));
    const fresh: Round[] = [];
    const ops: Op[] = [];

    if (history.length < MIN_HISTORY) {
      const past = (await lynxResults(key, { limit: 250 })).reverse();
      for (const r of past) {
        if (known.has(r.id)) continue;
        known.add(r.id);
        fresh.push(r);
        history.push(r);
      }
      history.sort((a, b) => Date.parse(a.settledAt) - Date.parse(b.settledAt));
    }

    let active: ActiveSignal | null = st.active
      ? {
          id: st.active.id,
          side: st.active.side,
          gale: st.active.gale === 1 ? 1 : 0,
          lastRoundId: st.active.last_round_id,
          createdAt: st.active.created_at,
        }
      : null;
    let lastSettled: LastSettled | null = st.last_settled
      ? { status: st.last_settled.status, settledAt: st.last_settled.settled_at }
      : null;
    const canEmit = !st.maintenance && !!st.robot_enabled;

    const last = history[history.length - 1];
    const latest = await lynxLatest(key, { wait: WAIT_SECONDS, after: last?.id });

    if (latest.status === 401 || latest.status === 403) {
      await apply({ connected: false, error: "A mesa recusou a chave." });
      return { status: 200, body: { connected: false } };
    }
    if (latest.status !== 200 && latest.status !== 304) {
      await apply({ rounds: fresh.map(toDb), connected: recentlyOk, error: "Mesa sem resposta." });
      return { status: 200, body: { connected: recentlyOk } };
    }

    const round = latest.round;
    if (round && !known.has(round.id)) {
      let incoming: Round[] = [round];
      if (last && Date.parse(round.startedAt) - Date.parse(last.settledAt) > MISSED_GAP_MS) {
        const missed = await lynxResults(key, { limit: 100, after: last.id });
        if (missed.length > 0) incoming = missed;
        if (!incoming.some((r) => r.id === round.id)) incoming.push(round);
      }
      incoming = incoming.filter((r) => !known.has(r.id));
      incoming.forEach((r, i) => {
        known.add(r.id);
        history.push(r);
        fresh.push(r);
        const isLast = i === incoming.length - 1;
        const live = isLast && now() - Date.parse(r.settledAt) < LIVE_MS;
        const out = processRound({ history, active, lastSettled, live, canEmit, now: now() });
        ops.push(...out.ops);
        active = out.active;
        lastSettled = out.lastSettled;
      });
    }

    const stale = active as ActiveSignal | null;
    if (stale && now() - Date.parse(stale.createdAt) > STALE_SIGNAL_MS) {
      ops.push({ op: "drop", id: stale.id });
    }

    const newest = history[history.length - 1];
    const tableAlive = !!newest && now() - Date.parse(newest.settledAt) < TABLE_SILENT_MS;
    await apply({
      rounds: fresh.map(toDb),
      ops: ops.map(toDbOp),
      connected: tableAlive,
      percents: tablePercents(history),
      error: tableAlive ? null : "A mesa está sem rodadas no momento.",
    });
    return { status: 200, body: { rounds: fresh.length, ops: ops.length } };
  } catch (err) {
    console.error("robot tick failed", err);
    await apply({ connected: recentlyOk, error: "Falha ao falar com a mesa." }).catch(() => undefined);
    return { status: 200, body: { connected: recentlyOk } };
  }
}
