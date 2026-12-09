import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import cardBacBo from "@/assets/card-bacbo.jpg";
import cardMegaSicBac from "@/assets/card-megasicbac.jpg";
import { BrandLoader, ResponsibleFooter } from "@/components/Brand";
import { useLiveTopic, useSession } from "@/hooks/use-session";
import { getBackend } from "@/lib/backend";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/robos")({
  head: () => pageHead("Robôs", "Escolha o robô de sinais.", { noindex: true }),
  component: Robots,
});

const ART: Record<string, string> = { bacbo: cardBacBo, megasicbac: cardMegaSicBac };
const LOADER_MS = 2400;

function Robots() {
  const { profile } = useSession();
  const navigate = useNavigate();
  const [opening, setOpening] = useState<string | null>(null);
  const { data: robots, isPending, isError, refetch } = useQuery({
    queryKey: ["robots"],
    queryFn: () => getBackend().listRobots(),
    refetchInterval: 30_000,
  });
  useLiveTopic("robots", ["robots"]);

  useEffect(() => {
    if (!opening) return;
    const id = window.setTimeout(() => {
      void navigate({ to: "/robo/$slug", params: { slug: opening } });
    }, LOADER_MS);
    return () => window.clearTimeout(id);
  }, [opening, navigate]);

  const firstName = profile?.name.split(" ")[0] ?? "";

  return (
    <>
      {opening && <BrandLoader />}
      <header className="animate-rise">
        <p className="text-sm text-muted-foreground">Olá, {firstName}</p>
        <h1 className="mt-0.5 text-2xl font-bold">Escolha o seu robô</h1>
      </header>

      {isError ? (
        <div className="glass mt-6 rounded-2xl p-6 text-center text-sm text-muted-foreground">
          Não foi possível carregar os robôs.{" "}
          <button type="button" className="text-foreground underline" onClick={() => void refetch()}>
            Tentar de novo
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-3.5 md:max-w-xl md:gap-5">
          {isPending
            ? [0, 1].map((i) => <div key={i} className="skeleton aspect-[3/4.6]" />)
            : robots.map((robot, i) => {
                const available = robot.enabled;
                return (
                  <button
                    key={robot.slug}
                    type="button"
                    disabled={!available}
                    onClick={() => setOpening(robot.slug)}
                    aria-label={`${robot.name}, ${robot.provider}: ${available ? "disponível" : "indisponível"}`}
                    className={cn(
                      "glass animate-rise overflow-hidden rounded-2xl text-center",
                      available ? "press hover:border-foreground/20" : "cursor-not-allowed",
                    )}
                    style={{ "--i": i + 1 } as React.CSSProperties}
                  >
                    <div className="relative">
                      <img
                        src={ART[robot.slug]}
                        alt=""
                        width={530}
                        height={706}
                        className={cn("aspect-[3/4] w-full object-cover", !available && "opacity-45 grayscale")}
                      />
                      <span
                        className={cn(
                          "absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider backdrop-blur-md",
                          available ? "bg-background/70 text-success" : "bg-background/80 text-muted-foreground",
                        )}
                      >
                        <span
                          className={cn("size-1.5 rounded-full", available ? "animate-blink bg-success" : "bg-muted-foreground")}
                        />
                        {available ? "Disponível" : "Indisponível"}
                      </span>
                    </div>
                    <div className="px-3 py-3.5">
                      <p className={cn("font-display text-[15px] font-bold tracking-wide", !available && "text-muted-foreground")}>
                        {robot.name.toUpperCase()}
                      </p>
                      <p className="mt-0.5 text-[11px] tracking-[0.2em] text-muted-foreground">
                        {robot.provider.toUpperCase()}
                      </p>
                    </div>
                  </button>
                );
              })}
        </div>
      )}
      <ResponsibleFooter className="mt-10" />
    </>
  );
}
