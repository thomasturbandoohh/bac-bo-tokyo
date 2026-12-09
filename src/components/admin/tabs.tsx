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
