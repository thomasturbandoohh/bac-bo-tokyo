// Backend real: o projeto Supabase do dono da plataforma.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { testTableKey } from "@/lib/table.functions";

import type {
  AccountStatus,
  AdminStats,
  ApiStatus,
  AppSettings,
  AuthUser,
  Backend,
  Profile,
  Robot,
  Signal,
  TableState,
  Topic,
} from "./types";

const TABLE_OF: Record<Topic, string> = {
  profile: "profiles",
  settings: "app_settings",
  robots: "robots",
  table: "table_state",
  signals: "signals",
};

function authMessage(raw: string): string {
  const m = raw.toLowerCase();
  if (m.includes("already registered") || m.includes("already been registered")) {
    return "Este e-mail já tem uma conta. Use a aba Entrar.";
  }
  if (m.includes("invalid login")) return "E-mail ou senha incorretos.";
  if (m.includes("not confirmed")) return "Confirme o seu e-mail antes de entrar.";
  if (m.includes("password")) return "Senha fraca. Use pelo menos 8 caracteres.";
  if (m.includes("rate limit") || m.includes("too many")) {
    return "Muitas tentativas. Espere um pouco e tente de novo.";
  }
  if (m.includes("signups not allowed") || m.includes("disabled")) {
    return "O cadastro está desativado no momento.";
  }
  return "Não foi possível concluir. Tente de novo.";
}

function fail(error: { message: string } | null, fallback: string): void {
  if (!error) return;
  // Mensagens das funções do painel já vêm em português.
  const friendly = /[áãçéêíóõú]|Você|Apenas|Chave|Nenhuma/.test(error.message);
  throw new Error(friendly ? error.message : fallback);
}

type Row = Record<string, unknown>;
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0) || 0);

function toProfile(r: Row, admins: Set<string>): Profile {
  const id = str(r["id"]);
  return {
    id,
    name: str(r["name"]),
    email: str(r["email"]),
    avatarUrl: typeof r["avatar_url"] === "string" ? r["avatar_url"] : null,
    status: str(r["status"], "pending") as AccountStatus,
    accessUntil: typeof r["access_until"] === "string" ? r["access_until"] : null,
    onboardingDone: r["onboarding_done"] === true,
    soundEnabled: r["sound_enabled"] !== false,
    vibrationEnabled: r["vibration_enabled"] !== false,
    isAdmin: admins.has(id),
    createdAt: str(r["created_at"]),
  };
}

function toSignal(r: Row): Signal {
  return {
    id: str(r["id"]),
    robot: str(r["robot"]),
    side: r["side"] === "banker" ? "banker" : "player",
    gale: r["gale"] === 1 ? 1 : 0,
    status: str(r["status"], "pending") as Signal["status"],
    createdAt: str(r["created_at"]),
    betUntil: str(r["bet_until"]),
    settledAt: typeof r["settled_at"] === "string" ? r["settled_at"] : null,
  };
}

export function createSupabaseBackend(url: string, key: string): Backend {
  const sb: SupabaseClient = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  let channelSeq = 0;

  const adminIds = async (): Promise<Set<string>> => {
    const { data } = await sb.from("user_roles").select("user_id").eq("role", "admin");
    return new Set((data ?? []).map((r) => str((r as Row)["user_id"])));
  };

  const origin = () => window.location.origin;

  return {
    mode: "supabase",

    async getUser() {
      const { data } = await sb.auth.getSession();
      const u = data.session?.user;
      return u ? { id: u.id, email: u.email ?? "" } : null;
    },

    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_event, session) => {
        const u = session?.user;
        const next: AuthUser | null = u ? { id: u.id, email: u.email ?? "" } : null;
        cb(next);
      });
      return () => data.subscription.unsubscribe();
    },

    async signUp({ name, email, password }) {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { name }, emailRedirectTo: origin() },
      });
      if (error) throw new Error(authMessage(error.message));
      // Com confirmação de e-mail ligada, um e-mail repetido volta sem identidades.
      if (data.user && data.user.identities && data.user.identities.length === 0) {
        throw new Error("Este e-mail já tem uma conta. Use a aba Entrar.");
      }
      return { needsEmailConfirm: !data.session };
    },

    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(authMessage(error.message));
    },

    async signOut() {
      await sb.auth.signOut();
    },

    async getProfile(userId) {
      const [{ data, error }, roles] = await Promise.all([
        sb.from("profiles").select("*").eq("id", userId).maybeSingle(),
        sb.from("user_roles").select("user_id").eq("user_id", userId).eq("role", "admin"),
      ]);
      if (error) throw new Error("Não foi possível carregar o seu perfil.");
      if (!data) return null;
      const admins = new Set((roles.data ?? []).map((r) => str((r as Row)["user_id"])));
      return toProfile(data as Row, admins);
    },

    async updatePrefs(userId, patch) {
      const row: Row = {};
      if (patch.soundEnabled !== undefined) row["sound_enabled"] = patch.soundEnabled;
      if (patch.vibrationEnabled !== undefined) row["vibration_enabled"] = patch.vibrationEnabled;
      const { error } = await sb.from("profiles").update(row).eq("id", userId);
      fail(error, "Não foi possível salvar.");
    },

    async completeOnboarding(userId, answers) {
      const { error } = await sb
        .from("profiles")
        .update({ onboarding: answers, onboarding_done: true })
        .eq("id", userId);
      fail(error, "Não foi possível salvar as suas respostas.");
    },

    async uploadAvatar(userId, image) {
      const path = `${userId}/foto-${Date.now()}.jpg`;
      const up = await sb.storage
        .from("avatars")
        .upload(path, image, { contentType: "image/jpeg", upsert: true });
      fail(up.error, "Não foi possível enviar a foto.");
      const { data } = sb.storage.from("avatars").getPublicUrl(path);
      const { error } = await sb.from("profiles").update({ avatar_url: data.publicUrl }).eq("id", userId);
      fail(error, "Não foi possível salvar a foto.");
    },

    async getSettings(): Promise<AppSettings> {
      const { data, error } = await sb.from("app_settings").select("*").eq("id", 1).maybeSingle();
      if (error || !data) throw new Error("Não foi possível carregar a plataforma.");
      const r = data as Row;
      return {
        maintenance: r["maintenance"] === true,
        notice: {
          active: r["notice_active"] === true,
          emoji: str(r["notice_emoji"], "📢"),
          text: str(r["notice_text"]),
          updatedAt: str(r["notice_updated_at"]),
        },
      };
    },

    async listRobots(): Promise<Robot[]> {
      const { data, error } = await sb.from("robots").select("*").order("sort");
      if (error) throw new Error("Não foi possível carregar os robôs.");
      return (data ?? []).map((r) => {
        const row = r as Row;
        return {
          slug: str(row["slug"]),
          name: str(row["name"]),
          provider: str(row["provider"]),
          enabled: row["enabled"] === true,
        };
      });
    },

    async getTableState(robot): Promise<TableState | null> {
      const { data } = await sb.from("table_state").select("*").eq("robot", robot).maybeSingle();
      if (!data) return null;
      const r = data as Row;
      return {
        connected: r["connected"] === true,
        playerPct: num(r["player_pct"]),
        bankerPct: num(r["banker_pct"]),
        tiePct: num(r["tie_pct"]),
        updatedAt: str(r["updated_at"]),
      };
    },

    async getLatestSignal(robot) {
      const { data } = await sb
        .from("signals")
        .select("*")
        .eq("robot", robot)
        .order("created_at", { ascending: false })
        .limit(1);
      const row = data?.[0];
      return row ? toSignal(row as Row) : null;
    },

    async listSignals(robot, limit) {
      const { data, error } = await sb
        .from("signals")
        .select("*")
        .eq("robot", robot)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error("Não foi possível carregar o histórico.");
      return (data ?? []).map((r) => toSignal(r as Row));
    },

    async clockOffset() {
      const before = Date.now();
      const { data } = await sb.rpc("server_time");
      const after = Date.now();
      if (typeof data !== "string") return 0;
      return Date.parse(data) - (before + after) / 2;
    },

    subscribe(topic, cb) {
      const channel = sb
        .channel(`bbt-${topic}-${++channelSeq}`)
        .on("postgres_changes", { event: "*", schema: "public", table: TABLE_OF[topic] }, () => cb())
        .subscribe();
      return () => {
        void sb.removeChannel(channel);
      };
    },

    admin: {
      async listUsers() {
        const [{ data, error }, admins] = await Promise.all([
          sb.from("profiles").select("*").order("created_at", { ascending: false }).limit(1000),
          adminIds(),
        ]);
        if (error) throw new Error("Não foi possível carregar os usuários.");
        return (data ?? []).map((r) => toProfile(r as Row, admins));
      },
      async setStatus(userId, status) {
        const { error } = await sb.rpc("admin_set_status", { _user: userId, _status: status });
        fail(error, "Não foi possível alterar o usuário.");
      },
      async setAccessUntil(userId, until) {
        const { error } = await sb.rpc("admin_set_access_until", { _user: userId, _until: until });
        fail(error, "Não foi possível salvar a validade.");
      },
      async deleteUser(userId) {
        const { error } = await sb.rpc("admin_delete_user", { _user: userId });
        fail(error, "Não foi possível excluir o usuário.");
      },
      async setRobotEnabled(slug, enabled) {
        const { error } = await sb.from("robots").update({ enabled }).eq("slug", slug);
        fail(error, "Não foi possível alterar o robô.");
      },
      async saveNotice(notice) {
        const { error } = await sb
          .from("app_settings")
          .update({
            notice_active: notice.active,
            notice_emoji: notice.emoji,
            notice_text: notice.text,
            notice_updated_at: new Date().toISOString(),
          })
          .eq("id", 1);
        fail(error, "Não foi possível salvar o aviso.");
      },
      async setMaintenance(on) {
        const { error } = await sb.from("app_settings").update({ maintenance: on }).eq("id", 1);
        fail(error, "Não foi possível alterar a manutenção.");
      },
      async stats(): Promise<AdminStats> {
        const { data, error } = await sb.rpc("admin_stats");
        if (error || !data) throw new Error("Não foi possível carregar as estatísticas.");
        const r = data as Row;
        return {
          activeUsers: num(r["active_users"]),
          pendingUsers: num(r["pending_users"]),
          signalsToday: num(r["signals_today"]),
          winsToday: num(r["wins_today"]),
          lossesToday: num(r["losses_today"]),
          winsTotal: num(r["wins_total"]),
          lossesTotal: num(r["losses_total"]),
        };
      },
      async apiStatus(): Promise<ApiStatus> {
        const { data, error } = await sb.rpc("admin_api_status");
        if (error || !data) throw new Error("Não foi possível ver o estado da mesa.");
        const r = data as Row;
        return {
          enabled: r["enabled"] === true,
          last4: typeof r["last4"] === "string" ? r["last4"] : null,
          connected: r["connected"] === true,
          lastError: typeof r["last_error"] === "string" ? r["last_error"] : null,
        };
      },
      async apiConnect(key) {
        const { data } = await sb.auth.getSession();
        const token = data.session?.access_token;
        if (!token) throw new Error("Sua sessão expirou. Entre de novo.");
        const test = await testTableKey({ data: { key, token } });
        if (!test.ok) throw new Error(test.message);
        const { error } = await sb.rpc("admin_api_save", { _key: key, _url: origin() });
        fail(error, "Não foi possível salvar a chave.");
      },
      async apiReconnect() {
        const { error } = await sb.rpc("admin_api_reconnect", { _url: origin() });
        fail(error, "Não foi possível reconectar.");
      },
      async apiDisable() {
        const { error } = await sb.rpc("admin_api_disable");
        fail(error, "Não foi possível desligar a mesa.");
      },
    },
  };
}
