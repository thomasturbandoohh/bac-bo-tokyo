import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { getBackend, isConfigured, type AppSettings, type AuthUser, type Profile, type Topic } from "@/lib/backend";
import { setFeedbackPrefs, showPopup } from "@/lib/popups";

interface SessionValue {
  /** Falso até sabermos se há alguém conectado e, havendo, quem é. */
  ready: boolean;
  user: AuthUser | null;
  profile: Profile | null;
  settings: AppSettings | null;
  /** Não deu para carregar o perfil ou a plataforma. */
  failed: boolean;
  retry: () => void;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

/** Refaz a consulta sempre que o servidor avisa que algo daquele assunto mudou. */
export function useLiveTopic(topic: Topic, queryKey: readonly unknown[], enabled = true): void {
  const qc = useQueryClient();
  const key = JSON.stringify(queryKey);
  useEffect(() => {
    if (!enabled || !isConfigured) return;
    return getBackend().subscribe(topic, () => {
      void qc.invalidateQueries({ queryKey: JSON.parse(key) as unknown[] });
    });
  }, [topic, key, enabled, qc]);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    if (!isConfigured) {
      setAuthReady(true);
      return;
    }
    const backend = getBackend();
    let alive = true;
    const off = backend.onAuthChange((next) => {
      if (!alive) return;
      setUser((prev) => (prev?.id === next?.id ? prev : next));
      setAuthReady(true);
    });
    void backend.getUser().then((u) => {
      if (!alive) return;
      setUser((prev) => (prev?.id === u?.id ? prev : u));
      setAuthReady(true);
    });
    return () => {
      alive = false;
      off();
    };
  }, []);

  const userId = user?.id;
  const profileQuery = useQuery({
    queryKey: ["profile", userId],
    queryFn: () => getBackend().getProfile(userId ?? ""),
    enabled: !!userId,
    refetchInterval: 20_000,
  });
  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: () => getBackend().getSettings(),
    enabled: !!userId,
    refetchInterval: 30_000,
  });
  useLiveTopic("profile", ["profile", userId], !!userId);
  useLiveTopic("settings", ["settings"], !!userId);

  const signOut = useCallback(async () => {
    if (isConfigured) await getBackend().signOut();
    setUser(null);
    qc.clear();
  }, [qc]);

  const profile = profileQuery.data ?? null;
  const settings = settingsQuery.data ?? null;

  useEffect(() => {
    setFeedbackPrefs({
      sound: profile?.soundEnabled ?? true,
      vibration: profile?.vibrationEnabled ?? true,
    });
  }, [profile?.soundEnabled, profile?.vibrationEnabled]);

  // Conta bloqueada ou excluída: avisa e desconecta.
  const kicked = useRef(false);
  useEffect(() => {
    if (!userId) {
      kicked.current = false;
      return;
    }
    if (kicked.current || !profileQuery.isSuccess) return;
    if (profile?.status === "blocked") {
      kicked.current = true;
      showPopup({
        emoji: "🔒",
        title: "Acesso bloqueado",
        description: "Sua conta foi bloqueada pelo administrador",
        tone: "lock",
      });
      void signOut();
    } else if (profile === null) {
      kicked.current = true;
      void signOut();
    }
  }, [userId, profile, profileQuery.isSuccess, signOut]);

  // Manutenção ligada com o usuário dentro: avisa na hora.
  const wasMaintenance = useRef<boolean | null>(null);
  useEffect(() => {
    if (!settings) return;
    if (wasMaintenance.current === false && settings.maintenance && !profile?.isAdmin) {
      showPopup({
        emoji: "🛠️",
        title: "Em manutenção",
        description: "A plataforma entrou em manutenção. Voltamos em breve.",
        tone: "maintenance",
      });
    }
    wasMaintenance.current = settings.maintenance;
  }, [settings, profile?.isAdmin]);

  const failed = !!user && (profileQuery.isError || settingsQuery.isError);
  const loaded = !user || failed || (profileQuery.isSuccess && settingsQuery.isSuccess);
  const refetchProfile = profileQuery.refetch;
  const refetchSettings = settingsQuery.refetch;
  const retry = useCallback(() => {
    void refetchProfile();
    void refetchSettings();
  }, [refetchProfile, refetchSettings]);

  const value = useMemo<SessionValue>(
    () => ({ ready: authReady && loaded, user, profile, settings, failed, retry, signOut }),
    [authReady, loaded, user, profile, settings, failed, retry, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession precisa estar dentro de <SessionProvider>.");
  return ctx;
}
