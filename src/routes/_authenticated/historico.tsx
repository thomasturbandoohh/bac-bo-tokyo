import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Check, X } from "lucide-react";
import { useEffect, useRef } from "react";

import { Emoji } from "@/components/Emoji";
import { useLiveTopic } from "@/hooks/use-session";
import { getBackend, type Signal } from "@/lib/backend";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/historico")({
  head: () => pageHead("Histórico", "Sinais enviados e seus resultados.", { noindex: true }),
  component: HistoryPage,
});

const LABEL: Record<Signal["status"], string> = {
  pending: "Em andamento",
  g1: "No G1",
  win: "WIN",
  win_g1: "WIN no G1",
  win_tie: "WIN Empate",
  loss: "LOSS",
};

function Bead({ signal, size = "md" }: { signal: Signal; size?: "sm" | "md" }) {
  const tie = signal.status === "win_tie";
  const loss = signal.status === "loss";
  const open = signal.status === "pending" || signal.status === "g1";
  const color = tie ? "tie" : signal.side === "player" ? "player" : "banker";
  return (
    <span
      title={LABEL[signal.status]}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full text-[9px] font-extrabold leading-none",
        size === "md" ? "size-8" : "size-7",
        loss || open ? "border-2 bg-transparent" : "text-background",
        color === "player" && (loss || open ? "border-player text-player" : "bg-player"),
        color === "banker" && (loss || open ? "border-banker text-banker" : "bg-banker"),
        color === "tie" && "bg-tie",
        open && "animate-blink",
      )}
    >
      {loss ? (
        <X className="size-3.5" strokeWidth={3.5} aria-hidden />
      ) : signal.status === "win_g1" ? (
        "G1"
      ) : open ? null : (
        <Check className="size-3.5" strokeWidth={3.5} aria-hidden />
      )}
      <span className="sr-only">{LABEL[signal.status]}</span>
    </span>
  );
}

const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" });

function HistoryPage() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["signals", "bacbo"],
    queryFn: () => getBackend().listSignals("bacbo", 120),
    refetchInterval: 15_000,
  });
  useLiveTopic("signals", ["signals", "bacbo"]);

  const road = useRef<HTMLDivElement>(null);
  const count = data?.length ?? 0;
  useEffect(() => {
    const el = road.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [count]);

  const signals = data ?? [];
  const tally = {
    win: signals.filter((s) => s.status === "win").length,
    g1: signals.filter((s) => s.status === "win_g1").length,
    tie: signals.filter((s) => s.status === "win_tie").length,
    loss: signals.filter((s) => s.status === "loss").length,
  };
  const chronological = [...signals].reverse();

  return (
    <>
      <header className="animate-rise">
        <h1 className="text-2xl font-bold">Histórico</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Sinais enviados pelo robô Bac Bo</p>
      </header>

      {isPending ? (
        <div className="mt-6 space-y-4" aria-busy="true">
          <div className="skeleton h-20" />
          <div className="skeleton h-56" />
          <div className="skeleton h-40" />
        </div>
      ) : isError ? (
        <div className="glass mt-6 rounded-2xl p-6 text-center text-sm text-muted-foreground">
          Não foi possível carregar o histórico.{" "}
          <button type="button" className="text-foreground underline" onClick={() => void refetch()}>
            Tentar de novo
          </button>
        </div>
      ) : signals.length === 0 ? (
        <div className="glass mt-6 animate-rise rounded-3xl px-6 py-10 text-center">
          <Emoji char="🤖" size={56} />
          <h2 className="mt-4 text-lg font-bold">Nenhum sinal ainda</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Assim que o robô enviar a primeira entrada, ela aparece aqui com o resultado.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1.1fr_1fr] lg:items-start">
          <div className="space-y-4">
            <div className="grid animate-rise grid-cols-4 gap-2.5" style={{ "--i": 1 } as React.CSSProperties}>
              {[
                { n: tally.win, label: "WIN", cls: "text-success" },
                { n: tally.g1, label: "WIN G1", cls: "text-player" },
                { n: tally.tie, label: "EMPATE", cls: "text-tie" },
                { n: tally.loss, label: "LOSS", cls: "text-banker" },
              ].map((c) => (
                <div key={c.label} className="glass rounded-2xl px-2 py-3.5 text-center">
                  <p className={cn("font-display text-2xl font-extrabold tabular-nums", c.cls)}>{c.n}</p>
                  <p className="mt-0.5 text-[10px] font-semibold tracking-wider text-muted-foreground">{c.label}</p>
                </div>
              ))}
            </div>

            <section
              className="glass animate-rise rounded-3xl p-4"
              style={{ "--i": 2 } as React.CSSProperties}
              aria-label="Mapa dos sinais"
            >
              <div ref={road} className="overflow-x-auto pb-1">
                <div className="grid w-max grid-flow-col grid-rows-6 gap-1.5">
                  {chronological.map((s) => (
                    <Bead key={s.id} signal={s} size="sm" />
                  ))}
                </div>
              </div>
              <div className="mt-3.5 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-border pt-3 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <i className="size-2.5 rounded-full bg-player" /> Azul
                </span>
                <span className="flex items-center gap-1.5">
                  <i className="size-2.5 rounded-full bg-banker" /> Vermelho
                </span>
                <span className="flex items-center gap-1.5">
                  <i className="size-2.5 rounded-full bg-tie" /> Empate
                </span>
                <span className="flex items-center gap-1.5">
                  <i className="size-2.5 rounded-full border-2 border-muted-foreground" /> LOSS
                </span>
              </div>
            </section>
          </div>

          <section className="glass animate-rise rounded-3xl p-2" style={{ "--i": 3 } as React.CSSProperties}>
            <ul className="divide-y divide-border">
              {signals.slice(0, 40).map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-3 py-3">
                  <Bead signal={s} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">Entrada no {s.side === "player" ? "Azul" : "Vermelho"}</p>
                    <p className="text-xs text-muted-foreground">
                      {day.format(new Date(s.createdAt))} às {time.format(new Date(s.createdAt))}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 text-xs font-bold",
                      s.status === "loss"
                        ? "text-banker"
                        : s.status === "win_tie"
                          ? "text-tie"
                          : s.status === "pending" || s.status === "g1"
                            ? "text-muted-foreground"
                            : "text-success",
                    )}
                  >
                    {LABEL[s.status]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}
