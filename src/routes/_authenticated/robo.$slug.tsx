import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { ResponsibleFooter } from "@/components/Brand";
import { RobotCard } from "@/components/robot/RobotCard";
import { TableBars } from "@/components/robot/TableBars";
import { useServerNow } from "@/hooks/use-clock";
import { useLiveTopic } from "@/hooks/use-session";
import { getBackend, type Signal } from "@/lib/backend";
import { pageHead } from "@/lib/head";
import { showPopup } from "@/lib/popups";
import { phaseOf } from "@/lib/robot/phase";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/robo/$slug")({
  head: () => pageHead("Robô", "Sinais ao vivo do robô.", { noindex: true }),
  component: Dashboard,
});

const SIDE_TEXT = { player: "🔵 Azul", banker: "🔴 Vermelho" } as const;

/** Popup do resultado quando o sinal aberto muda de estado. */
function announce(signal: Signal): void {
  const side = SIDE_TEXT[signal.side];
  switch (signal.status) {
    case "win":
      return showPopup({ emoji: "✅", title: "WIN", description: `Entrada bateu no ${side}`, tone: "win" });
    case "win_g1":
      return showPopup({ emoji: "✅", title: "WIN no G1", description: `Entrada bateu no ${side}`, tone: "win" });
    case "win_tie":
      return showPopup({ emoji: "🟡", title: "WIN Empate", description: "A proteção pagou", tone: "tie" });
    case "g1":
      return showPopup({ emoji: "🔁", title: "G1", description: `Faça o G1, repita a entrada no ${side}`, tone: "gale" });
    case "loss":
      return showPopup({ emoji: "❌", title: "LOSS", description: "Entrada não bateu", tone: "loss" });
    default:
      return;
  }
}

function Dashboard() {
  const { slug } = Route.useParams();
  const now = useServerNow();

  const robots = useQuery({ queryKey: ["robots"], queryFn: () => getBackend().listRobots(), refetchInterval: 30_000 });
  const table = useQuery({
    queryKey: ["table", slug],
    queryFn: () => getBackend().getTableState(slug),
    refetchInterval: 8000,
  });
  const signal = useQuery({
    queryKey: ["signal", slug],
    queryFn: () => getBackend().getLatestSignal(slug),
    refetchInterval: 2500,
  });
  useLiveTopic("robots", ["robots"]);
  useLiveTopic("table", ["table", slug]);
  useLiveTopic("signals", ["signal", slug]);

  const current = signal.data ?? null;
  const seen = useRef<{ id: string; status: Signal["status"] } | null>(null);
  const loadedOnce = useRef(false);
  const [arrival, setArrival] = useState<{ id: string; at: number } | null>(null);
  const nowRef = useRef(now);
  nowRef.current = now;
  useEffect(() => {
    if (!signal.isSuccess) return;
    const prev = seen.current;
    seen.current = current ? { id: current.id, status: current.status } : null;
    // Sinal novo que chegou com a tela aberta: marca a hora em que apareceu aqui.
    if (loadedOnce.current && current && current.status === "pending" && prev?.id !== current.id) {
      setArrival({ id: current.id, at: nowRef.current });
    }
    loadedOnce.current = true;
    // Só avisa mudanças vistas ao vivo, nunca o que já estava fechado ao abrir a tela.
    if (prev && current && prev.id === current.id && prev.status !== current.status) announce(current);
  }, [current, signal.isSuccess]);

  const robot = robots.data?.find((r) => r.slug === slug);
  const loading = robots.isPending || table.isPending || signal.isPending;

  if (robots.isSuccess && !robot) {
    return (
      <div className="glass mt-10 rounded-3xl p-8 text-center">
        <h1 className="text-xl font-bold">Robô não encontrado</h1>
        <Link to="/robos" className="mt-4 inline-block text-sm text-player underline underline-offset-4">
          Voltar para os robôs
        </Link>
      </div>
    );
  }

  const phase = phaseOf({
    robotEnabled: !!robot?.enabled,
    table: table.data,
    signal: current,
    now,
    seenAt: arrival && arrival.id === current?.id ? arrival.at : undefined,
  });
  const online = phase !== "off" && phase !== "disconnected";
  const t = table.data;

  return (
    <>
      <header className="flex animate-rise items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/robos"
            aria-label="Voltar para os robôs"
            className="press flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary/60"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold leading-tight">{robot?.name ?? "Robô"}</h1>
            <p className="text-[11px] tracking-[0.2em] text-muted-foreground">{robot?.provider.toUpperCase()}</p>
          </div>
        </div>
        {!loading && (
          <span
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold",
              online ? "border-success/30 bg-success/10 text-success" : "border-border bg-secondary/60 text-muted-foreground",
            )}
          >
            <span className={cn("size-1.5 rounded-full", online ? "animate-blink bg-success" : "bg-muted-foreground")} />
            {online ? "Ao vivo" : "Offline"}
          </span>
        )}
      </header>

      {loading ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2 lg:items-center" aria-busy="true">
          <div className="skeleton h-40 sm:h-48" />
          <div className="skeleton h-64" />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 lg:grid-cols-2 lg:items-center lg:gap-6">
          <div className="animate-rise" style={{ "--i": 1 } as React.CSSProperties}>
            <TableBars player={t?.playerPct ?? 0} banker={t?.bankerPct ?? 0} tie={t?.tiePct ?? 0} muted={!online} />
          </div>
          <div className="animate-rise" style={{ "--i": 2 } as React.CSSProperties}>
            <RobotCard phase={phase} signal={current} now={now} />
          </div>
        </div>
      )}
      <ResponsibleFooter className="mt-10" />
    </>
  );
}
