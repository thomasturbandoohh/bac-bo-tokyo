import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Check } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { Brand, ResponsibleFooter } from "@/components/Brand";
import { Confetti } from "@/components/Confetti";
import { Emoji } from "@/components/Emoji";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useSession } from "@/hooks/use-session";
import { getBackend, type OnboardingAnswers } from "@/lib/backend";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    key: "experience",
    tag: "Experiência",
    question: "Você já joga Bac Bo?",
    options: ["Nunca joguei", "Jogo às vezes", "Jogo todo dia"],
  },
  {
    key: "house",
    tag: "Casa de apostas",
    question: "Qual plataforma você usa?",
    options: ["Bet365", "Betano", "Blaze", "Stake", "KTO", "Superbet", "Outra"],
  },
  {
    key: "bankroll",
    tag: "Banca",
    question: "Quanto você costuma separar para jogar?",
    options: ["Até R$ 50", "R$ 50 a R$ 200", "R$ 200 a R$ 500", "R$ 500 a R$ 1.000", "Acima de R$ 1.000"],
  },
  {
    key: "style",
    tag: "Perfil de jogo",
    question: "Como você prefere jogar?",
    options: ["Conservador", "Moderado", "Agressivo"],
  },
] as const;

const TOTAL = 5;

export function Questionnaire() {
  const { user } = useSession();
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [otherHouse, setOtherHouse] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [celebrating, setCelebrating] = useState(false);

  const save = useMutation({
    mutationFn: async () => {
      if (!user) return;
      const house = answers["house"] === "Outra" ? `Outra: ${otherHouse.trim()}` : (answers["house"] ?? "");
      const payload: OnboardingAnswers = {
        experience: answers["experience"] ?? "",
        house,
        bankroll: answers["bankroll"] ?? "",
        style: answers["style"] ?? "",
      };
      await getBackend().completeOnboarding(user.id, payload);
    },
    onSuccess: () => setCelebrating(true),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível salvar."),
  });

  const finish = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["profile"] });
  }, [qc]);

  const current = STEPS[step];
  const chosen = current ? answers[current.key] : undefined;
  const canAdvance = current
    ? !!chosen && (current.key !== "house" || chosen !== "Outra" || otherHouse.trim().length >= 2)
    : agreed;
  // A barra enche a cada etapa respondida e fecha em 100% ao terminar.
  const progress = celebrating ? 100 : Math.round(((step + (canAdvance ? 1 : 0)) / TOTAL) * 100);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-8 pt-6">
      {celebrating && <Confetti onDone={finish} />}
      <header className="space-y-5">
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/8"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          aria-label="Progresso do questionário"
        >
          <div
            className="line-live h-full rounded-full transition-[width] duration-700 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0 || celebrating}
            className="press flex items-center gap-1.5 text-sm text-muted-foreground disabled:invisible"
          >
            <ArrowLeft className="size-4" aria-hidden /> Voltar
          </button>
          <span className="text-xs font-semibold tracking-widest text-muted-foreground">
            ETAPA {step + 1} DE {TOTAL}
          </span>
        </div>
      </header>

      <main key={step} className="flex flex-1 flex-col justify-center py-8">
        {celebrating ? (
          <div className="animate-swap text-center">
            <Emoji char="🎉" size={72} />
            <h1 className="mt-5 text-2xl font-bold">Tudo pronto!</h1>
            <p className="mt-2 text-sm text-muted-foreground">Abrindo os seus robôs…</p>
          </div>
        ) : current ? (
          <div className="animate-swap">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-player">{current.tag}</p>
            <h1 className="mt-2 text-2xl font-bold leading-tight">{current.question}</h1>
            <div className="mt-6 grid gap-2.5" role="radiogroup" aria-label={current.question}>
              {current.options.map((opt, i) => {
                const active = chosen === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setAnswers((a) => ({ ...a, [current.key]: opt }))}
                    className={cn(
                      "press animate-rise flex items-center justify-between rounded-2xl border px-4 py-3.5 text-left text-[15px] font-semibold",
                      active
                        ? "border-player/70 bg-player/15 text-foreground"
                        : "border-border bg-secondary/50 text-foreground/90",
                    )}
                    style={{ "--i": i } as React.CSSProperties}
                  >
                    {opt}
                    <span
                      className={cn(
                        "flex size-5 items-center justify-center rounded-full border",
                        active ? "border-player bg-player text-background" : "border-foreground/25",
                      )}
                    >
                      {active && <Check className="size-3.5" aria-hidden />}
                    </span>
                  </button>
                );
              })}
            </div>
            {current.key === "house" && chosen === "Outra" && (
              <Input
                autoFocus
                value={otherHouse}
                onChange={(e) => setOtherHouse(e.target.value)}
                maxLength={40}
                placeholder="Qual plataforma?"
                aria-label="Nome da plataforma"
                className="mt-3 h-12 animate-swap rounded-xl bg-secondary/50"
              />
            )}
          </div>
        ) : (
          <div className="animate-swap">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-player">Termos de uso</p>
            <h1 className="mt-2 text-2xl font-bold leading-tight">Antes de começar</h1>
            <div className="glass mt-6 space-y-4 rounded-2xl p-5 text-sm leading-relaxed text-muted-foreground">
              <div className="flex gap-3">
                <Emoji char="🔞" size={28} />
                <p>
                  <strong className="text-foreground">Proibido para menores de 18 anos.</strong> Esta
                  plataforma é só para adultos.
                </p>
              </div>
              <div className="flex gap-3">
                <Emoji char="⚠️" size={28} />
                <p>
                  <strong className="text-foreground">Jogue com responsabilidade.</strong> Os sinais
                  são análises da mesa e não garantem ganho. Aposte só o que você pode perder e pare
                  quando não for mais diversão.
                </p>
              </div>
            </div>
            <label className="mt-5 flex cursor-pointer items-start gap-3 text-sm leading-relaxed">
              <Checkbox
                checked={agreed}
                onCheckedChange={(v) => setAgreed(v === true)}
                className="mt-0.5 size-5"
              />
              <span>
                Tenho 18 anos ou mais e aceito os{" "}
                <Link to="/termos" target="_blank" className="text-player underline underline-offset-4">
                  Termos de uso
                </Link>{" "}
                e o aviso de jogo responsável.
              </span>
            </label>
          </div>
        )}
      </main>

      {!celebrating && (
        <footer className="space-y-5">
          <Button
            variant="cta"
            size="xl"
            className="w-full"
            disabled={!canAdvance || save.isPending}
            onClick={() => (step < TOTAL - 1 ? setStep(step + 1) : save.mutate())}
          >
            {step < TOTAL - 1 ? "Continuar" : save.isPending ? "Salvando…" : "Concluir"}
          </Button>
          <div className="flex justify-center">
            <Brand size="sm" className="opacity-60" />
          </div>
          <ResponsibleFooter />
        </footer>
      )}
    </div>
  );
}
