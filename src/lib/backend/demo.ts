// Modo demonstração: roda sozinho no navegador enquanto o Supabase não está conectado.
// As contas ficam só neste aparelho e a mesa é SIMULADA (dados sorteados),
// mas o motor do robô e as regras de WIN / G1 / LOSS são os mesmos do modo real.
import { randomRound, tablePercents, type Round } from "@/lib/robot/engine";
import { processRound, type ActiveSignal, type LastSettled } from "@/lib/robot/process";

import type {
  AppSettings,
  AuthUser,
  Backend,
  Profile,
  Robot,
  Signal,
  TableState,
  Topic,
} from "./types";

const KEY = "bbt-demo-v1";
const LEADER_KEY = "bbt-demo-leader";
const ROUND_MS = 22_000;

interface DemoUser extends Profile {
  passHash: string;
}

interface DemoDb {
  users: DemoUser[];
  session: string | null;
  settings: AppSettings;
  robots: Robot[];
  table: TableState;
  signals: Signal[];
  lastRoundOf: Record<string, string>;
  rounds: Round[];
  api: { enabled: boolean; last4: string | null };
}

const emptyDb = (): DemoDb => ({
  users: [],
  session: null,
  settings: {
    maintenance: false,
    notice: { active: false, emoji: "📢", text: "", updatedAt: new Date().toISOString() },
  },
  robots: [
    { slug: "bacbo", name: "Bac Bo", provider: "Evolution", enabled: true },
    { slug: "megasicbac", name: "Mega Sic Bac", provider: "Pragmatic", enabled: false },
  ],
  table: { connected: false, playerPct: 0, bankerPct: 0, tiePct: 0, updatedAt: new Date(0).toISOString() },
  signals: [],
  lastRoundOf: {},
  rounds: [],
  api: { enabled: false, last4: null },
});

function load(): DemoDb {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return { ...emptyDb(), ...(JSON.parse(raw) as Partial<DemoDb>) };
  } catch {
    // armazenamento indisponível ou corrompido: começa do zero
  }
  return emptyDb();
}

function save(db: DemoDb): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    // sem espaço: a demonstração segue só em memória nesta visita
  }
}

async function hash(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(`bbt:${text}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

const uid = () => crypto.randomUUID();
const publicUser = (u: DemoUser): Profile => {
  const { passHash: _omit, ...rest } = u;
  return rest;
};

export function createDemoBackend(): Backend {
  const listeners = new Map<Topic, Set<() => void>>();
  const authListeners = new Set<(u: AuthUser | null) => void>();
  const tabId = uid();
  let nextRoundAt = Date.now() + 6000;

  const emit = (...topics: Topic[]) => {
    for (const t of topics) listeners.get(t)?.forEach((cb) => cb());
  };
  const emitAuth = () => {
    const db = load();
    const u = db.users.find((x) => x.id === db.session);
    authListeners.forEach((cb) => cb(u ? { id: u.id, email: u.email } : null));
  };

  const requireAdmin = (db: DemoDb) => {
    const me = db.users.find((u) => u.id === db.session);
    if (!me?.isAdmin) throw new Error("Apenas o administrador pode fazer isso.");
    return me;
  };

  const mutate = <T>(fn: (db: DemoDb) => T, ...topics: Topic[]): T => {
    const db = load();
    const out = fn(db);
    save(db);
    emit(...topics);
    return out;
  };

  // --- mesa simulada -------------------------------------------------
  const isLeader = (): boolean => {
    const now = Date.now();
    try {
      const raw = window.localStorage.getItem(LEADER_KEY);
      const cur = raw ? (JSON.parse(raw) as { id: string; at: number }) : null;
      if (cur && cur.id !== tabId && now - cur.at < 4000) return false;
      window.localStorage.setItem(LEADER_KEY, JSON.stringify({ id: tabId, at: now }));
    } catch {
      return true;
    }
    return true;
  };

  const pushRound = (db: DemoDb, now: number) => {
    if (db.rounds.length < 200) {
      const seeded: Round[] = [];
      for (let i = 220; i > 0; i--) {
        seeded.push(randomRound(uid(), new Date(now - i * ROUND_MS).toISOString()));
      }
      db.rounds = seeded;
    }
    const round = randomRound(uid(), new Date(now).toISOString());
    db.rounds = [...db.rounds, round].slice(-260);

    const open = db.signals.find((s) => s.status === "pending" || s.status === "g1");
    const active: ActiveSignal | null = open
      ? {
          id: open.id,
          side: open.side,
          gale: open.gale,
          lastRoundId: db.lastRoundOf[open.id] ?? "",
          createdAt: open.createdAt,
        }
      : null;
    const settled = db.signals.find((s) => s.settledAt);
    const lastSettled: LastSettled | null =
      settled?.settledAt ? { status: settled.status, settledAt: settled.settledAt } : null;
    const bacbo = db.robots.find((r) => r.slug === "bacbo");

    const { ops } = processRound({
      history: db.rounds,
      active,
      lastSettled,
      live: true,
      canEmit: !db.settings.maintenance && !!bacbo?.enabled,
      now,
    });

    for (const op of ops) {
      if (op.op === "new") {
        const id = uid();
        db.signals.unshift({
          id,
          robot: "bacbo",
          side: op.side,
          gale: 0,
          status: "pending",
          createdAt: new Date(now).toISOString(),
          betUntil: new Date(now + op.betMs).toISOString(),
          settledAt: null,
        });
        db.lastRoundOf = { [id]: op.roundId };
      } else if (op.op === "settle") {
        const s = db.signals.find((x) => x.id === op.id);
        if (!s) continue;
        s.status = op.status;
        s.gale = op.gale;
        if (op.status === "g1") {
          s.betUntil = new Date(now + op.betMs).toISOString();
          db.lastRoundOf = { [s.id]: op.roundId };
        } else {
          s.settledAt = new Date(now).toISOString();
        }
      }
    }
    db.signals = db.signals.slice(0, 300);
    const pct = tablePercents(db.rounds);
    db.table = {
      connected: true,
      playerPct: pct.player,
      bankerPct: pct.banker,
      tiePct: pct.tie,
      updatedAt: new Date(now).toISOString(),
    };
  };

  const tick = () => {
    if (!isLeader()) return;
    const db = load();
    if (!db.api.enabled) return;
    const now = Date.now();
    if (now >= nextRoundAt) {
      nextRoundAt = now + ROUND_MS;
      pushRound(db, now);
      save(db);
      emit("signals", "table");
    } else if (now - Date.parse(db.table.updatedAt) > 10_000 || !db.table.connected) {
      db.table = { ...db.table, connected: true, updatedAt: new Date(now).toISOString() };
      save(db);
      emit("table");
    }
  };

  // Um sinal que ficou aberto de uma visita anterior não tem mais como fechar.
  mutate((db) => {
    db.signals = db.signals.filter(
      (s) =>
        (s.status !== "pending" && s.status !== "g1") ||
        Date.now() - Date.parse(s.createdAt) < 60_000,
    );
  });
  window.setInterval(tick, 1000);
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    emit("profile", "settings", "robots", "table", "signals");
    emitAuth();
  });

  return {
    mode: "demo",

    async getUser() {
      const db = load();
      const u = db.users.find((x) => x.id === db.session);
      return u ? { id: u.id, email: u.email } : null;
    },

    onAuthChange(cb) {
      authListeners.add(cb);
      return () => authListeners.delete(cb);
    },

    async signUp({ name, email, password }) {
      const passHash = await hash(password);
      mutate((db) => {
        const mail = email.trim().toLowerCase();
        if (db.users.some((u) => u.email === mail)) {
          throw new Error("Este e-mail já tem uma conta. Use a aba Entrar.");
        }
        const first = !db.users.some((u) => u.isAdmin);
        const user: DemoUser = {
          id: uid(),
          name: name.trim(),
          email: mail,
          avatarUrl: null,
          status: first ? "approved" : "pending",
          accessUntil: null,
          onboardingDone: false,
          soundEnabled: true,
          vibrationEnabled: true,
          isAdmin: first,
          createdAt: new Date().toISOString(),
          passHash,
        };
        db.users.push(user);
        db.session = user.id;
      }, "profile");
      emitAuth();
      return { needsEmailConfirm: false };
    },

    async signIn(email, password) {
      const passHash = await hash(password);
      mutate((db) => {
        const u = db.users.find((x) => x.email === email.trim().toLowerCase());
        if (!u || u.passHash !== passHash) throw new Error("E-mail ou senha incorretos.");
        db.session = u.id;
      });
      emitAuth();
    },

    async signOut() {
      mutate((db) => {
        db.session = null;
      });
      emitAuth();
    },

    async getProfile(userId) {
      const u = load().users.find((x) => x.id === userId);
      return u ? publicUser(u) : null;
    },

    async updatePrefs(userId, patch) {
      mutate((db) => {
        const u = db.users.find((x) => x.id === userId);
        if (!u) return;
        if (patch.soundEnabled !== undefined) u.soundEnabled = patch.soundEnabled;
        if (patch.vibrationEnabled !== undefined) u.vibrationEnabled = patch.vibrationEnabled;
      }, "profile");
    },

    async completeOnboarding(userId) {
      mutate((db) => {
        const u = db.users.find((x) => x.id === userId);
        if (u) u.onboardingDone = true;
      }, "profile");
    },

    async uploadAvatar(userId, image) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Não foi possível ler a foto."));
        reader.readAsDataURL(image);
      });
      mutate((db) => {
        const u = db.users.find((x) => x.id === userId);
        if (u) u.avatarUrl = dataUrl;
      }, "profile");
    },

    async getSettings() {
      return load().settings;
    },
    async listRobots() {
      return load().robots;
    },
    async getTableState(robot) {
      const db = load();
      if (robot !== "bacbo") return { ...emptyDb().table };
      return db.api.enabled ? db.table : { ...db.table, connected: false };
    },
    async getLatestSignal(robot) {
      return load().signals.find((s) => s.robot === robot) ?? null;
    },
    async listSignals(robot, limit) {
      return load()
        .signals.filter((s) => s.robot === robot)
        .slice(0, limit);
    },
    async clockOffset() {
      return 0;
    },

    subscribe(topic, cb) {
      const set = listeners.get(topic) ?? new Set<() => void>();
      listeners.set(topic, set);
      set.add(cb);
      return () => set.delete(cb);
    },

    admin: {
      async listUsers() {
        const db = load();
        requireAdmin(db);
        return [...db.users].reverse().map(publicUser);
      },
      async setStatus(userId, status) {
        mutate((db) => {
          const me = requireAdmin(db);
          if (me.id === userId) throw new Error("Você não pode alterar a sua própria conta.");
          const u = db.users.find((x) => x.id === userId);
          if (u) u.status = status;
        }, "profile");
      },
      async setAccessUntil(userId, until) {
        mutate((db) => {
          requireAdmin(db);
          const u = db.users.find((x) => x.id === userId);
          if (u) u.accessUntil = until;
        }, "profile");
      },
      async deleteUser(userId) {
        mutate((db) => {
          const me = requireAdmin(db);
          if (me.id === userId) throw new Error("Você não pode excluir a sua própria conta.");
          db.users = db.users.filter((x) => x.id !== userId);
        }, "profile");
      },
      async setRobotEnabled(slug, enabled) {
        mutate((db) => {
          requireAdmin(db);
          const r = db.robots.find((x) => x.slug === slug);
          if (r) r.enabled = enabled;
        }, "robots");
      },
      async saveNotice(notice) {
        mutate((db) => {
          requireAdmin(db);
          db.settings.notice = { ...notice, updatedAt: new Date().toISOString() };
        }, "settings");
      },
      async setMaintenance(on) {
        mutate((db) => {
          requireAdmin(db);
          db.settings.maintenance = on;
        }, "settings");
      },
      async stats() {
        const db = load();
        requireAdmin(db);
        const day = new Date();
        day.setHours(0, 0, 0, 0);
        const today = db.signals.filter((s) => Date.parse(s.createdAt) >= day.getTime());
        const won = (s: Signal) => s.status === "win" || s.status === "win_g1" || s.status === "win_tie";
        return {
          activeUsers: db.users.filter(
            (u) => u.status === "approved" && (!u.accessUntil || Date.parse(u.accessUntil) > Date.now()),
          ).length,
          pendingUsers: db.users.filter((u) => u.status === "pending").length,
          signalsToday: today.length,
          winsToday: today.filter(won).length,
          lossesToday: today.filter((s) => s.status === "loss").length,
          winsTotal: db.signals.filter(won).length,
          lossesTotal: db.signals.filter((s) => s.status === "loss").length,
        };
      },
      async apiStatus() {
        const db = load();
        requireAdmin(db);
        return {
          enabled: db.api.enabled,
          last4: db.api.last4,
          connected: db.api.enabled && db.table.connected,
          lastError: null,
        };
      },
      async apiConnect(key) {
        const clean = key.trim();
        if (clean.length < 8) throw new Error("Chave inválida. Confira e tente de novo.");
        mutate((db) => {
          requireAdmin(db);
          db.api = { enabled: true, last4: clean.slice(-4) };
          db.table = { ...db.table, connected: true, updatedAt: new Date().toISOString() };
        }, "table");
        nextRoundAt = Date.now() + 5000;
      },
      async apiReconnect() {
        mutate((db) => {
          requireAdmin(db);
          if (!db.api.last4) throw new Error("Nenhuma chave cadastrada.");
          db.api.enabled = true;
          db.table = { ...db.table, connected: true, updatedAt: new Date().toISOString() };
        }, "table");
        nextRoundAt = Date.now() + 5000;
      },
      async apiDisable() {
        mutate((db) => {
          requireAdmin(db);
          db.api.enabled = false;
          db.table = { ...db.table, connected: false };
        }, "table");
      },
    },
  };
}
