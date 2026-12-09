import { useEffect, useRef, useState } from "react";

import { Emoji } from "@/components/Emoji";
import type { Signal } from "@/lib/backend";
import type { Phase } from "@/lib/robot/phase";
import { cn } from "@/lib/utils";

const ANALYZING = ["Analisando a mesa…", "Analisando padrões…", "Analisando possível entrada…"];

const SIDE = {
  player: { color: "AZUL", name: "Azul", bet: "Aposte no Jogador", emoji: "🔵", text: "text-player", bar: "bg-player", glow: "var(--player)" },
  banker: { color: "VERMELHO", name: "Vermelho", bet: "Aposte na Casa", emoji: "🔴", text: "text-banker", bar: "bg-banker", glow: "var(--banker)" },
} as const;

/** Barra fina de carregamento infinito, lisa. */
function GlideBar({ className }: { className?: string }) {
  return (
    <div className={cn("h-[3px] w-full overflow-hidden rounded-full bg-foreground/8", className)} aria-hidden>
      <div className="h-full w-2/5 animate-glide rounded-full bg-linear-to-r from-transparent via-foreground/70 to-transparent" />
    </div>
  );
}

function RotatingLine() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setI((v) => (v + 1) % ANALYZING.length), 2800);
    return () => window.clearInterval(id);
  }, []);
  return (
    <p key={i} className="animate-swap text-sm text-muted-foreground" aria-live="off">
      {ANALYZING[i]}
    </p>
  );
}

function Idle({ emoji, title, children }: { emoji: string; title: string; children: React.ReactNode }) {
  return (
    <div className="flex animate-swap flex-col items-center px-6 py-9 text-center">
      <div className="flex size-20 items-center justify-center rounded-full bg-background/60 ring-1 ring-border">
        <Emoji char={emoji} size={44} />
      </div>
      <h2 className="mt-5 text-2xl font-extrabold tracking-tight">{title}</h2>
      <div className="mt-1.5 flex min-h-5 w-full flex-col items-center">{children}</div>
    </div>
  );
}

export function RobotCard({ phase, signal, now }: { phase: Phase; signal: Signal | null; now: number }) {
  // Tempo total da barra de aposta: fixado quando a entrada aparece.
  const total = useRef<{ key: string; ms: number } | null>(null);
  const side = signal ? SIDE[signal.side] : null;
  const isEntry = phase === "entry" && !!signal && !!side;

  let fraction = 0;
  if (isEntry && signal) {
    const until = Date.parse(signal.betUntil);
    const key = `${signal.id}:${signal.gale}`;
    if (total.current?.key !== key) total.current = { key, ms: Math.max(1000, until - now) };
    fraction = Math.max(0, Math.min(1, (until - now) / total.current.ms));
  }

  return (
    <section
      aria-live="polite"
      data-testid="robot-card"
      data-phase={phase}
      className={cn("glass overflow-hidden rounded-3xl", isEntry && "animate-glow")}
      style={side ? ({ "--glow": side.glow } as React.CSSProperties) : undefined}
    >
      {phase === "off" && (
        <Idle emoji="😴" title="Robô desligado">
          <p className="text-sm text-muted-foreground">O administrador desligou este robô por enquanto.</p>
        </Idle>
      )}

      {phase === "disconnected" && (
        <Idle emoji="📡" title="Mesa desconectada">
          <p className="text-sm text-muted-foreground">Os sinais voltam assim que a mesa reconectar.</p>
        </Idle>
      )}

      {phase === "analyzing" && (
        <Idle emoji="🤖" title="Aguarde">
          <RotatingLine />
          <GlideBar className="mt-6 max-w-56" />
        </Idle>
      )}

      {phase === "entering" && (
        <Idle emoji="🎯" title="Entrando…">
          <p className="text-sm text-muted-foreground">Preparando a entrada</p>
          <GlideBar className="mt-6 max-w-56" />
        </Idle>
      )}

      {isEntry && signal && side && (
        <div className="animate-swap px-6 pb-6 pt-8 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-muted-foreground">
            {signal.gale === 1 ? (
              <>
                G1 <Emoji char="🔁" size={14} /> Repita a entrada
              </>
            ) : (
              "Entrada confirmada"
            )}
          </p>
          <div className="mt-5 flex items-center justify-center gap-4">
            <Emoji char={side.emoji} size={56} />
            <div className="text-left">
              <p className={cn("font-display text-4xl font-extrabold leading-none", side.text)}>{side.color}</p>
              <p className="mt-1 text-sm font-semibold text-muted-foreground">{side.bet}</p>
            </div>
          </div>
          <div className="mx-auto mt-5 flex w-fit items-center gap-2 rounded-xl border border-tie/25 bg-tie/10 px-3.5 py-2 text-sm font-semibold text-foreground/90">
            <Emoji char="🟡" size={18} /> Proteção do empate
          </div>
          <div className="mt-6">
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/8"
              role="progressbar"
              aria-label="Tempo para apostar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(fraction * 100)}
            >
              <div
                className={cn("h-full origin-left rounded-full transition-transform duration-300 ease-linear", side.bar)}
                style={{ transform: `scaleX(${fraction})` }}
              />
            </div>
            <p className="mt-2 text-[11px] tracking-wider text-muted-foreground">TEMPO PARA APOSTAR</p>
          </div>
        </div>
      )}

      {phase === "waiting" && (
        <Idle emoji="⏳" title="Aguarde o resultado da mesa…">
          {side && (
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              Entrada no <Emoji char={side.emoji} size={15} /> {side.name}
              {signal?.gale === 1 ? " · G1" : ""}
            </p>
          )}
          <GlideBar className="mt-6 max-w-56" />
        </Idle>
      )}
    </section>
  );
}
