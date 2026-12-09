import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/** Número que desliza suavemente até o novo valor. */
function useSmooth(target: number): number {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now();
    const origin = from.current;
    if (origin === target) return;
    let frame = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 900);
      const eased = 1 - Math.pow(1 - k, 3);
      const next = origin + (target - origin) * eased;
      from.current = next;
      setValue(next);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return Math.round(value);
}

const EASE = "transition-[height] duration-[900ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]";

function SideBar({
  label,
  pct,
  side,
  muted,
}: {
  label: string;
  pct: number;
  side: "player" | "banker";
  muted: boolean;
}) {
  const shown = useSmooth(pct);
  const player = side === "player";
  return (
    <div
      className={cn(
        "relative h-40 flex-1 overflow-hidden sm:h-48",
        player ? "rounded-l-3xl bg-player-deep/60" : "rounded-r-3xl bg-banker-deep/60",
        muted && "opacity-50 saturate-50",
      )}
    >
      <div
        className={cn("absolute inset-x-0 bottom-0", EASE, player ? "bg-player" : "bg-banker")}
        style={{ height: `${Math.max(6, Math.min(100, pct))}%` }}
      >
        <div className="h-px w-full bg-foreground/35" />
      </div>
      <div
        className={cn(
          "absolute inset-y-0 flex flex-col justify-center",
          player ? "left-0 pl-5 sm:pl-7" : "right-0 items-end pr-5 sm:pr-7",
        )}
      >
        <span className="font-display text-4xl font-extrabold leading-none tabular-nums drop-shadow-md sm:text-5xl">
          {shown}%
        </span>
        <span className="mt-1.5 text-[11px] font-semibold tracking-[0.22em] text-foreground/85">{label}</span>
      </div>
    </div>
  );
}

export function TableBars({
  player,
  banker,
  tie,
  muted = false,
}: {
  player: number;
  banker: number;
  tie: number;
  muted?: boolean;
}) {
  const tieShown = useSmooth(tie);
  return (
    <section aria-label="Resultados recentes da mesa" className="relative flex items-center">
      <SideBar label="JOGADOR" pct={player} side="player" muted={muted} />
      <div className="w-1.5 shrink-0" />
      <SideBar label="CASA" pct={banker} side="banker" muted={muted} />
      <div className="absolute left-1/2 top-1/2 size-[7.5rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-background p-2 sm:size-36">
        <div
          className={cn(
            "relative flex size-full flex-col items-center justify-center overflow-hidden rounded-full border-4 border-tie bg-tie-deep",
            muted && "opacity-60 saturate-50",
          )}
        >
          <div
            className={cn("absolute inset-x-0 bottom-0 bg-tie", EASE)}
            style={{ height: `${Math.max(8, Math.min(100, tie * 2.5))}%` }}
          />
          <span className="relative font-display text-3xl font-extrabold leading-none tabular-nums text-background sm:text-4xl">
            {tieShown}%
          </span>
          <span className="relative mt-1 text-[10px] font-bold tracking-[0.22em] text-background/85">EMPATE</span>
        </div>
      </div>
    </section>
  );
}
