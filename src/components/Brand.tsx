import { cn } from "@/lib/utils";

const LETTERS = ["B", "A", "C", "", "B", "O"];

/** Título "BAC BO" espaçado com a linha "• LIVE" em azul, amarelo e vermelho. */
export function Brand({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const title = size === "lg" ? "text-5xl" : size === "md" ? "text-4xl" : "text-xl";
  return (
    <div className={cn("inline-flex flex-col items-center", className)}>
      <span
        className={cn(
          "font-display font-extrabold leading-none tracking-[0.32em] text-foreground",
          title,
        )}
        style={{ marginRight: "-0.32em" }}
      >
        BAC BO
      </span>
      <LiveLine small={size === "sm"} />
    </div>
  );
}

function LiveLine({ small, animated }: { small?: boolean; animated?: boolean }) {
  return (
    <div className={cn("flex w-full items-center gap-2", small ? "mt-1.5" : "mt-3")}>
      <span className="h-[2px] flex-1 overflow-hidden rounded-full bg-foreground/10">
        <span className={cn("line-live block h-full w-full", animated && "animate-fill-line")} />
      </span>
      <span
        className={cn(
          "flex items-center gap-1.5 font-display font-semibold tracking-[0.3em] text-muted-foreground",
          small ? "text-[9px]" : "text-[11px]",
        )}
      >
        <span className="size-1.5 animate-blink rounded-full bg-banker" />
        LIVE
      </span>
    </div>
  );
}

/** Tela cheia: o "BAC BO" se monta letra por letra e a linha "• LIVE" se preenche. */
export function BrandLoader() {
  return (
    <div
      className="fixed inset-0 z-[90] flex animate-fade items-center justify-center bg-background/95 backdrop-blur-xl"
      role="status"
      aria-label="Abrindo o robô"
      data-testid="robot-loader"
    >
      <div className="inline-flex flex-col items-center">
        <div className="flex font-display text-5xl font-extrabold leading-none sm:text-6xl">
          {LETTERS.map((l, i) =>
            l === "" ? (
              <span key={i} className="w-[0.5em]" />
            ) : (
              <span
                key={i}
                className="animate-letter px-[0.14em]"
                style={{ "--i": i } as React.CSSProperties}
              >
                {l}
              </span>
            ),
          )}
        </div>
        <LiveLine animated />
        <p
          className="mt-6 animate-rise text-xs tracking-[0.25em] text-muted-foreground"
          style={{ "--i": 12 } as React.CSSProperties}
        >
          CONECTANDO À MESA
        </p>
      </div>
    </div>
  );
}

export function ResponsibleFooter({ className }: { className?: string }) {
  return (
    <p className={cn("text-center text-[11px] leading-relaxed text-muted-foreground/80", className)}>
      Jogue com responsabilidade · Proibido para menores de 18 anos
    </p>
  );
}
