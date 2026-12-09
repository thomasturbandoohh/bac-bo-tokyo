import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Emoji } from "@/components/Emoji";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useLiveTopic, useSession } from "@/hooks/use-session";
import { getBackend, type AccountStatus, type Profile } from "@/lib/backend";
import { cn } from "@/lib/utils";

const oops = (e: unknown) => toast.error(e instanceof Error ? e.message : "Não deu certo. Tente de novo.");

function Panel({
  title,
  hint,
  children,
  className,
}: {
  title?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("glass animate-rise rounded-3xl p-5 sm:p-6", className)}>
      {title && <h2 className="text-base font-bold">{title}</h2>}
      {hint && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{hint}</p>}
      <div className={cn((title || hint) && "mt-4")}>{children}</div>
    </section>
  );
}

function TableChip({ connected }: { connected: boolean }) {
  return (
    <span
      data-testid="table-status"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold",
        connected ? "border-success/30 bg-success/10 text-success" : "border-banker/30 bg-banker/10 text-banker",
      )}
    >
      <span className={cn("size-1.5 rounded-full", connected ? "animate-blink bg-success" : "bg-banker")} />
      {connected ? "Mesa conectada" : "Mesa desconectada"}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Usuários                                                            */
/* ------------------------------------------------------------------ */

const STATUS_LABEL: Record<AccountStatus, string> = {
  pending: "Pendente",
  approved: "Ativo",
  rejected: "Recusado",
  blocked: "Bloqueado",
};
const STATUS_CLASS: Record<AccountStatus, string> = {
  pending: "border-tie/30 bg-tie/10 text-tie",
  approved: "border-success/30 bg-success/10 text-success",
  rejected: "border-border bg-secondary text-muted-foreground",
  blocked: "border-banker/30 bg-banker/10 text-banker",
};
const FILTERS: { key: AccountStatus; label: string }[] = [
  { key: "pending", label: "Pendentes" },
  { key: "approved", label: "Ativos" },
  { key: "blocked", label: "Bloqueados" },
  { key: "rejected", label: "Recusados" },
];
const date = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

function toDateInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function UsersTab() {
  const qc = useQueryClient();
  const { user: me } = useSession();
  const [filter, setFilter] = useState<AccountStatus>("pending");
  const [expiryFor, setExpiryFor] = useState<Profile | null>(null);
  const [expiryDate, setExpiryDate] = useState("");
  const [deleting, setDeleting] = useState<Profile | null>(null);

  const users = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => getBackend().admin.listUsers(),
    refetchInterval: 20_000,
  });
  useLiveTopic("profile", ["admin-users"]);
  const done = (msg: string) => {
    toast.success(msg);
    return qc.invalidateQueries({ queryKey: ["admin-users"] });
  };

  const setStatus = useMutation({
    mutationFn: (v: { id: string; status: AccountStatus }) => getBackend().admin.setStatus(v.id, v.status),
    onSuccess: (_d, v) =>
      done(
        v.status === "approved"
          ? "Usuário liberado."
          : v.status === "blocked"
            ? "Usuário bloqueado."
            : "Cadastro recusado.",
      ),
    onError: oops,
  });
  const setExpiry = useMutation({
    mutationFn: (v: { id: string; until: string | null }) => getBackend().admin.setAccessUntil(v.id, v.until),
    onSuccess: () => {
      setExpiryFor(null);
      return done("Validade salva.");
    },
    onError: oops,
  });
  const remove = useMutation({
    mutationFn: (id: string) => getBackend().admin.deleteUser(id),
    onSuccess: () => {
      setDeleting(null);
      return done("Usuário excluído.");
    },
    onError: oops,
  });

  const all = users.data ?? [];
  const counts = (s: AccountStatus) => all.filter((u) => u.status === s).length;
  const list = all.filter((u) => u.status === filter);
  const busy = setStatus.isPending;

  const openExpiry = (u: Profile) => {
    setExpiryDate(toDateInput(u.accessUntil));
    setExpiryFor(u);
  };
  const plusDays = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    setExpiryDate(toDateInput(d.toISOString()));
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filtrar usuários">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              "press shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold",
              filter === f.key
                ? "border-foreground/30 bg-foreground/10 text-foreground"
                : "border-border text-muted-foreground",
            )}
          >
            {f.label} <span className="ml-1 tabular-nums opacity-70">{counts(f.key)}</span>
          </button>
        ))}
      </div>

      {users.isPending ? (
        <div className="space-y-3" aria-busy="true">
          <div className="skeleton h-28" />
          <div className="skeleton h-28" />
        </div>
      ) : users.isError ? (
        <Panel>
          <p className="text-center text-sm text-muted-foreground">Não foi possível carregar os usuários.</p>
        </Panel>
      ) : list.length === 0 ? (
        <Panel>
          <p className="py-4 text-center text-sm text-muted-foreground">
            {filter === "pending" ? "Nenhum cadastro esperando aprovação." : "Ninguém nesta lista."}
          </p>
        </Panel>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {list.map((u, i) => {
            const self = u.id === me?.id;
            const locked = self || u.isAdmin;
            const expired = !!u.accessUntil && Date.parse(u.accessUntil) <= Date.now();
            return (
              <li
                key={u.id}
                className="glass animate-rise rounded-2xl p-4"
                style={{ "--i": Math.min(i, 8) } as React.CSSProperties}
              >
                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                  <span className="flex size-11 items-center justify-center overflow-hidden rounded-full bg-secondary text-sm font-bold">
                    {u.avatarUrl ? (
                      <img src={u.avatarUrl} alt="" className="size-full object-cover" />
                    ) : (
                      (u.name[0]?.toUpperCase() ?? "?")
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{u.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                  </div>
                  <span
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider",
                      STATUS_CLASS[u.status],
                    )}
                  >
                    {u.isAdmin ? "Admin" : STATUS_LABEL[u.status]}
                  </span>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Cadastro em {u.createdAt ? date.format(new Date(u.createdAt)) : "—"} · Validade:{" "}
                  <span className={cn("font-semibold", expired ? "text-banker" : "text-foreground/90")}>
                    {u.accessUntil
                      ? `${date.format(new Date(u.accessUntil))}${expired ? " (vencida)" : ""}`
                      : "sem prazo"}
                  </span>
                </p>
                {locked ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    {self ? "Esta é a sua conta." : "Conta de administrador."}
                  </p>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(u.status === "pending" || u.status === "rejected") && (
                      <Button
                        size="sm"
                        variant="cta"
                        disabled={busy}
                        onClick={() => setStatus.mutate({ id: u.id, status: "approved" })}
                      >
                        Aprovar
                      </Button>
                    )}
                    {u.status === "pending" && (
                      <Button
                        size="sm"
                        variant="glass"
                        disabled={busy}
                        onClick={() => setStatus.mutate({ id: u.id, status: "rejected" })}
                      >
                        Recusar
                      </Button>
                    )}
                    {u.status === "approved" && (
                      <Button
                        size="sm"
                        variant="glass"
                        disabled={busy}
                        onClick={() => setStatus.mutate({ id: u.id, status: "blocked" })}
                      >
                        Bloquear
                      </Button>
                    )}
                    {u.status === "blocked" && (
                      <Button
                        size="sm"
                        variant="cta"
                        disabled={busy}
                        onClick={() => setStatus.mutate({ id: u.id, status: "approved" })}
                      >
                        Desbloquear
                      </Button>
                    )}
                    <Button size="sm" variant="glass" onClick={() => openExpiry(u)}>
                      Validade
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-banker hover:text-banker"
                      onClick={() => setDeleting(u)}
                    >
                      Excluir
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={!!expiryFor} onOpenChange={(o) => !o && setExpiryFor(null)}>
        <DialogContent className="max-w-sm rounded-3xl">
          <DialogHeader>
            <DialogTitle>Validade do acesso</DialogTitle>
            <DialogDescription>
              {expiryFor?.name} perde o acesso aos robôs no fim do dia escolhido. O usuário não vê esta data.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {[7, 15, 30, 90].map((n) => (
                <Button key={n} size="sm" variant="glass" onClick={() => plusDays(n)}>
                  {n} dias
                </Button>
              ))}
            </div>
            <Label htmlFor="validade" className="text-xs text-muted-foreground">
              Válido até
            </Label>
            <Input
              id="validade"
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="h-11 rounded-xl"
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              variant="glass"
              disabled={setExpiry.isPending}
              onClick={() => expiryFor && setExpiry.mutate({ id: expiryFor.id, until: null })}
            >
              Sem prazo
            </Button>
            <Button
              variant="cta"
              disabled={!expiryDate || setExpiry.isPending}
              onClick={() =>
                expiryFor &&
                setExpiry.mutate({ id: expiryFor.id, until: new Date(`${expiryDate}T23:59:59`).toISOString() })
              }
            >
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent className="max-w-sm rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              A conta e os dados dessa pessoa são apagados de vez. Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                if (deleting) remove.mutate(deleting.id);
              }}
            >
              {remove.isPending ? "Excluindo…" : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* API (conexão com a mesa)                                            */
/* ------------------------------------------------------------------ */

export function ApiTab() {
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const [changing, setChanging] = useState(false);
  const status = useQuery({
    queryKey: ["admin-api"],
    queryFn: () => getBackend().admin.apiStatus(),
    refetchInterval: 5000,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-api"] });

  const connect = useMutation({
    mutationFn: (k: string) => getBackend().admin.apiConnect(k),
    onSuccess: () => {
      setKey("");
      setChanging(false);
      toast.success("Chave salva. Conectando à mesa…");
      return refresh();
    },
    onError: oops,
  });
  const reconnect = useMutation({
    mutationFn: () => getBackend().admin.apiReconnect(),
    onSuccess: () => {
      toast.success("Reconectando à mesa…");
      return refresh();
    },
    onError: oops,
  });
  const disable = useMutation({
    mutationFn: () => getBackend().admin.apiDisable(),
    onSuccess: () => {
      toast.success("Mesa desligada.");
      return refresh();
    },
    onError: oops,
  });

  if (status.isPending) return <div className="skeleton h-56" aria-busy="true" />;
  if (status.isError) {
    return (
      <Panel>
        <p className="text-center text-sm text-muted-foreground">Não foi possível ver o estado da mesa.</p>
      </Panel>
    );
  }
  const s = status.data;

  const keyForm = (label: string) => (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (key.trim().length >= 8) connect.mutate(key.trim());
      }}
    >
      <Label htmlFor="chave" className="text-xs font-semibold text-muted-foreground">
        Chave da LynxMetrics (Bac Bo Live)
      </Label>
      <Input
        id="chave"
        type="password"
        autoComplete="off"
        value={key}
        onChange={(e) => setKey(e.target.value)}
        maxLength={300}
        placeholder="Cole a chave aqui"
        className="h-12 rounded-xl bg-background/50 font-mono"
      />
      <Button
        type="submit"
        variant="cta"
        size="xl"
        className="w-full"
        disabled={key.trim().length < 8 || connect.isPending}
      >
        {connect.isPending ? "Testando a chave…" : label}
      </Button>
    </form>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <Panel title="Status da mesa">
        <TableChip connected={s.connected} />
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          {s.connected
            ? "O robô está recebendo as rodadas ao vivo."
            : s.enabled
              ? (s.lastError ?? "Tentando falar com a mesa. Isso pode levar alguns segundos.")
              : "A mesa está desligada. Os usuários veem “Mesa desconectada”."}
        </p>
      </Panel>

      {!s.enabled && !s.last4 ? (
        <Panel
          title="Conectar mesa"
          hint="A chave fica guardada só no servidor e nunca volta inteira para o navegador."
        >
          {keyForm("Ligar")}
        </Panel>
      ) : (
        <Panel title="Conexão">
          <p className="text-xs font-semibold text-muted-foreground">Chave em uso</p>
          <p className="mt-1 font-mono text-lg tracking-widest" data-testid="masked-key">
            ••••••••••••{s.last4}
          </p>
          {changing ? (
            <div className="mt-4 animate-swap">
              {keyForm("Salvar nova chave")}
              <Button variant="ghost" className="mt-2 w-full" onClick={() => setChanging(false)}>
                Cancelar
              </Button>
            </div>
          ) : (
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              <Button variant="glass" size="xl" onClick={() => setChanging(true)}>
                Alterar chave
              </Button>
              <Button variant="cta" size="xl" disabled={reconnect.isPending} onClick={() => reconnect.mutate()}>
                {reconnect.isPending ? "Reconectando…" : s.enabled ? "Reconectar" : "Ligar"}
              </Button>
              {s.enabled && (
                <Button
                  variant="ghost"
                  className="text-banker hover:text-banker sm:col-span-2"
                  disabled={disable.isPending}
                  onClick={() => disable.mutate()}
                >
                  Desligar mesa
                </Button>
              )}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Robôs                                                               */
/* ------------------------------------------------------------------ */

export function RobotsTab() {
  const qc = useQueryClient();
  const robots = useQuery({ queryKey: ["robots"], queryFn: () => getBackend().listRobots() });
  const toggle = useMutation({
    mutationFn: (v: { slug: string; enabled: boolean }) => getBackend().admin.setRobotEnabled(v.slug, v.enabled),
    onSuccess: (_d, v) => {
      toast.success(v.enabled ? "Robô ligado." : "Robô desligado.");
    },
    onError: oops,
    onSettled: () => qc.invalidateQueries({ queryKey: ["robots"] }),
  });

  if (robots.isPending) return <div className="skeleton h-40" aria-busy="true" />;
  return (
    <Panel
      title="Robôs"
      hint="Robô desligado aparece como indisponível para os usuários e para de enviar entradas."
      className="max-w-xl"
    >
      <ul className="divide-y divide-border">
        {(robots.data ?? []).map((r) => {
          const on = toggle.isPending && toggle.variables.slug === r.slug ? toggle.variables.enabled : r.enabled;
          return (
            <li key={r.slug} className="flex items-center gap-3 py-3.5">
              <Emoji char="🤖" size={28} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{r.name}</p>
                <p className="text-xs text-muted-foreground">
                  {r.provider}
                  {r.slug !== "bacbo" && " · ainda sem mesa conectada"}
                </p>
              </div>
              <Switch
                checked={on}
                onCheckedChange={(v) => toggle.mutate({ slug: r.slug, enabled: v })}
                aria-label={`Ligar ou desligar ${r.name}`}
              />
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Avisos                                                              */
/* ------------------------------------------------------------------ */

const NOTICE_EMOJIS = ["📢", "⚠️", "🎉", "🛠️", "✅", "🎯"];

export function NoticeTab() {
  const qc = useQueryClient();
  const { settings } = useSession();
  const [draft, setDraft] = useState<{ emoji: string; text: string } | null>(null);
  const current = settings?.notice;
  const emoji = draft?.emoji ?? current?.emoji ?? "📢";
  const text = draft?.text ?? current?.text ?? "";

  const save = useMutation({
    mutationFn: (active: boolean) => getBackend().admin.saveNotice({ active, emoji, text: text.trim() }),
    onSuccess: (_d, active) => {
      setDraft(null);
      toast.success(active ? "Aviso publicado para todos." : "Aviso retirado.");
      return qc.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: oops,
  });

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <Panel title="Aviso para todos" hint="Aparece uma vez para cada usuário, no centro da tela.">
        <p className="text-xs font-semibold text-muted-foreground">Emoji</p>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Emoji do aviso">
          {NOTICE_EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              role="radio"
              aria-checked={emoji === e}
              aria-label={e}
              onClick={() => setDraft({ emoji: e, text })}
              className={cn(
                "press flex size-11 items-center justify-center rounded-xl border",
                emoji === e ? "border-player/70 bg-player/15" : "border-border bg-secondary/50",
              )}
            >
              <Emoji char={e} size={24} />
            </button>
          ))}
        </div>
        <Label htmlFor="aviso" className="mt-4 block text-xs font-semibold text-muted-foreground">
          Mensagem
        </Label>
        <Textarea
          id="aviso"
          value={text}
          onChange={(e) => setDraft({ emoji, text: e.target.value })}
          maxLength={600}
          rows={4}
          placeholder="Escreva o aviso"
          className="mt-2 rounded-xl bg-background/50"
        />
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          <Button
            variant="cta"
            size="xl"
            disabled={!text.trim() || save.isPending}
            onClick={() => save.mutate(true)}
          >
            Publicar aviso
          </Button>
          <Button
            variant="glass"
            size="xl"
            disabled={!current?.active || save.isPending}
            onClick={() => save.mutate(false)}
          >
            Retirar aviso
          </Button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {current?.active ? "Há um aviso no ar agora." : "Nenhum aviso no ar."}
        </p>
      </Panel>

      <Panel title="Como o usuário vê">
        <div className="rounded-3xl border border-border bg-background/60 px-6 py-8 text-center">
          <Emoji char={emoji} size={60} />
          <p className="mt-4 text-lg font-bold">Aviso</p>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
            {text.trim() || "Sua mensagem aparece aqui."}
          </p>
        </div>
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Estatísticas                                                        */
/* ------------------------------------------------------------------ */

export function StatsTab() {
  const stats = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => getBackend().admin.stats(),
    refetchInterval: 15_000,
  });
  if (stats.isPending) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-28" />
        ))}
      </div>
    );
  }
  if (stats.isError) {
    return (
      <Panel>
        <p className="text-center text-sm text-muted-foreground">Não foi possível carregar as estatísticas.</p>
      </Panel>
    );
  }
  const s = stats.data;
  const rate = (w: number, l: number) => (w + l === 0 ? "—" : `${Math.round((w / (w + l)) * 100)}%`);
  const cards = [
    { label: "Usuários ativos", value: String(s.activeUsers), cls: "text-success" },
    { label: "Pendentes", value: String(s.pendingUsers), cls: "text-tie" },
    { label: "Sinais hoje", value: String(s.signalsToday), cls: "text-player" },
    { label: "Acerto hoje", value: rate(s.winsToday, s.lossesToday), cls: "text-foreground" },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c, i) => (
          <div
            key={c.label}
            className="glass animate-rise rounded-2xl p-4"
            style={{ "--i": i } as React.CSSProperties}
          >
            <p className="text-xs font-semibold text-muted-foreground">{c.label}</p>
            <p className={cn("mt-2 font-display text-3xl font-extrabold tabular-nums", c.cls)}>{c.value}</p>
          </div>
        ))}
      </div>
      <Panel
        title="Taxa de acerto real"
        hint="Contada pelos resultados da mesa. Empate conta como WIN; sinais em andamento ficam de fora."
      >
        <div className="grid grid-cols-3 gap-3 text-center">
          <div>
            <p className="font-display text-2xl font-extrabold tabular-nums">{rate(s.winsTotal, s.lossesTotal)}</p>
            <p className="text-xs text-muted-foreground">Desde o início</p>
          </div>
          <div>
            <p className="font-display text-2xl font-extrabold tabular-nums text-success">{s.winsTotal}</p>
            <p className="text-xs text-muted-foreground">WIN</p>
          </div>
          <div>
            <p className="font-display text-2xl font-extrabold tabular-nums text-banker">{s.lossesTotal}</p>
            <p className="text-xs text-muted-foreground">LOSS</p>
          </div>
        </div>
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Manutenção                                                          */
/* ------------------------------------------------------------------ */

export function MaintenanceTab() {
  const qc = useQueryClient();
  const { settings } = useSession();
  const toggle = useMutation({
    mutationFn: (on: boolean) => getBackend().admin.setMaintenance(on),
    onSuccess: (_d, on) => {
      toast.success(on ? "Manutenção ligada." : "Manutenção desligada.");
    },
    onError: oops,
    onSettled: () => qc.invalidateQueries({ queryKey: ["settings"] }),
  });
  const on = toggle.isPending ? toggle.variables : !!settings?.maintenance;
  return (
    <Panel className="max-w-xl">
      <div className="flex items-start gap-4">
        <Emoji char="🛠️" size={40} />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold">Modo manutenção</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Desliga tudo: os usuários veem só a tela “Em manutenção” e o robô para de enviar entradas
            até você desativar. Você continua com acesso ao painel.
          </p>
        </div>
        <Switch checked={on} onCheckedChange={(v) => toggle.mutate(v)} aria-label="Modo manutenção" />
      </div>
      {on && (
        <p className="mt-4 rounded-xl border border-tie/25 bg-tie/10 px-3.5 py-2.5 text-sm">
          A plataforma está em manutenção agora.
        </p>
      )}
    </Panel>
  );
}
