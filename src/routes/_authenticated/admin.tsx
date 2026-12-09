import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, BarChart3, Bot, Megaphone, Unplug, Users, Wrench, type LucideIcon } from "lucide-react";

import { ApiTab, MaintenanceTab, NoticeTab, RobotsTab, StatsTab, UsersTab } from "@/components/admin/tabs";
import { useSession } from "@/hooks/use-session";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

const TABS: { key: string; label: string; icon: LucideIcon }[] = [
  { key: "usuarios", label: "Usuários", icon: Users },
  { key: "api", label: "API", icon: Unplug },
  { key: "robos", label: "Robôs", icon: Bot },
  { key: "avisos", label: "Avisos", icon: Megaphone },
  { key: "estatisticas", label: "Estatísticas", icon: BarChart3 },
  { key: "manutencao", label: "Manutenção", icon: Wrench },
];

export const Route = createFileRoute("/_authenticated/admin")({
  validateSearch: (s: Record<string, unknown>): { aba?: string } => {
    const aba = s["aba"];
    return typeof aba === "string" ? { aba } : {};
  },
  head: () => pageHead("Painel admin", "Administração da plataforma.", { noindex: true }),
  component: AdminPage,
});

function AdminPage() {
  const { profile } = useSession();
  const { aba } = Route.useSearch();
  const navigate = Route.useNavigate();
  const active = TABS.some((t) => t.key === aba) ? aba : "usuarios";

  if (!profile?.isAdmin) {
    return (
      <div className="glass mt-10 rounded-3xl p-8 text-center">
        <h1 className="text-xl font-bold">Área restrita</h1>
        <p className="mt-2 text-sm text-muted-foreground">Só o administrador entra aqui.</p>
        <Link to="/robos" className="mt-4 inline-block text-sm text-player underline underline-offset-4">
          Voltar para os robôs
        </Link>
      </div>
    );
  }

  return (
    <>
      <header className="flex animate-rise items-center gap-3">
        <Link
          to="/perfil"
          aria-label="Voltar para o perfil"
          className="press flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary/60"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <h1 className="text-2xl font-bold">Painel admin</h1>
      </header>

      <div className="-mx-5 mt-5 overflow-x-auto px-5 pb-1" role="tablist" aria-label="Seções do painel">
        <div className="flex w-max gap-2">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active === key}
              onClick={() => void navigate({ to: ".", search: { aba: key }, replace: true })}
              className={cn(
                "press flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-semibold",
                active === key
                  ? "border-foreground/25 bg-foreground/10 text-foreground"
                  : "border-border bg-secondary/40 text-muted-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div key={active} className="mt-5">
        {active === "usuarios" && <UsersTab />}
        {active === "api" && <ApiTab />}
        {active === "robos" && <RobotsTab />}
        {active === "avisos" && <NoticeTab />}
        {active === "estatisticas" && <StatsTab />}
        {active === "manutencao" && <MaintenanceTab />}
      </div>
    </>
  );
}
