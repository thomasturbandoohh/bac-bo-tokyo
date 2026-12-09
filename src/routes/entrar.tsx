import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";

import loginDice from "@/assets/login-dice.jpg";
import { Brand, ResponsibleFooter } from "@/components/Brand";
import { Emoji } from "@/components/Emoji";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "@/hooks/use-session";
import { getBackend, isConfigured } from "@/lib/backend";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/entrar")({
  head: () => pageHead("Entrar", "Entre ou crie a sua conta no Bac Bo Tokyo."),
  component: AuthPage,
});

const signInSchema = z.object({
  email: z.string().trim().email("Digite um e-mail válido.").max(255),
  password: z.string().min(1, "Digite a sua senha.").max(128),
});

const signUpSchema = z.object({
  name: z.string().trim().min(2, "Digite o seu nome.").max(80, "Nome muito longo."),
  email: z.string().trim().email("Digite um e-mail válido.").max(255),
  password: z.string().min(8, "A senha precisa de pelo menos 8 caracteres.").max(128),
  terms: z.literal(true, { error: "Você precisa aceitar os Termos e a Política." }),
});

type Tab = "entrar" | "criar";

function AuthPage() {
  const { ready, user } = useSession();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("entrar");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [awaitingEmail, setAwaitingEmail] = useState(false);

  useEffect(() => {
    if (ready && user) void navigate({ to: "/robos", replace: true });
  }, [ready, user, navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isConfigured) {
      setError("A plataforma ainda não foi conectada ao banco de dados.");
      return;
    }
    const parsed =
      tab === "entrar"
        ? signInSchema.safeParse({ email, password })
        : signUpSchema.safeParse({ name, email, password, terms });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Confira os dados.");
      return;
    }
    setBusy(true);
    try {
      const backend = getBackend();
      if (tab === "entrar") {
        await backend.signIn(parsed.data.email, parsed.data.password);
      } else {
        const res = await backend.signUp({ name: name.trim(), email: email.trim(), password });
        if (res.needsEmailConfirm) setAwaitingEmail(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível concluir. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      {/* Foto só na parte de cima, dissolvendo em preto para não brigar com o card. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[58dvh]" aria-hidden>
        <img
          src={loginDice}
          alt=""
          fetchPriority="high"
          className="h-full w-full object-cover object-top opacity-80"
        />
        <div className="absolute inset-0 bg-linear-to-b from-background/10 via-background/55 to-background" />
      </div>

      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-end px-5 pb-8 pt-[22dvh] md:justify-center md:pt-10">
        <Brand size="lg" className="mb-8 animate-rise self-center" />

        {awaitingEmail ? (
          <section className="glass animate-swap rounded-3xl px-6 py-8 text-center">
            <Emoji char="⏳" size={60} />
            <h1 className="mt-4 text-xl font-bold">Confirmação pendente</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Sua conta foi criada. Enviamos um link de confirmação para{" "}
              <strong className="text-foreground">{email.trim()}</strong>. Depois de confirmar, o
              administrador vai analisar e aprovar o seu acesso.
            </p>
            <Button
              variant="glass"
              size="xl"
              className="mt-6 w-full"
              onClick={() => {
                setAwaitingEmail(false);
                setTab("entrar");
              }}
            >
              Voltar para o login
            </Button>
          </section>
        ) : (
          <section
            className="glass animate-rise rounded-3xl p-5 sm:p-6"
            style={{ "--i": 1 } as React.CSSProperties}
          >
            <div className="grid grid-cols-2 rounded-xl bg-background/60 p-1" role="tablist">
              {(["entrar", "criar"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => {
                    setTab(t);
                    setError(null);
                  }}
                  className={cn(
                    "press rounded-lg py-2.5 text-sm font-semibold transition-colors",
                    tab === t ? "bg-secondary text-foreground" : "text-muted-foreground",
                  )}
                >
                  {t === "entrar" ? "Entrar" : "Criar conta"}
                </button>
              ))}
            </div>

            <form key={tab} onSubmit={submit} noValidate className="mt-5 animate-swap space-y-4">
              {tab === "criar" && (
                <Field label="Nome" id="nome">
                  <Input
                    id="nome"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    maxLength={80}
                    placeholder="Como podemos te chamar"
                    className="h-12 rounded-xl bg-background/50"
                  />
                </Field>
              )}
              <Field label="E-mail" id="email">
                <Input
                  id="email"
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  maxLength={255}
                  placeholder="voce@email.com"
                  className="h-12 rounded-xl bg-background/50"
                />
              </Field>
              <Field label="Senha" id="senha">
                <Input
                  id="senha"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={tab === "entrar" ? "current-password" : "new-password"}
                  maxLength={128}
                  placeholder={tab === "entrar" ? "Sua senha" : "Mínimo de 8 caracteres"}
                  className="h-12 rounded-xl bg-background/50"
                />
              </Field>

              {tab === "criar" && (
                <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-relaxed text-muted-foreground">
                  <Checkbox
                    checked={terms}
                    onCheckedChange={(v) => setTerms(v === true)}
                    className="mt-0.5 size-5"
                    aria-label="Li e aceito os Termos de uso e a Política de privacidade"
                  />
                  <span>
                    Li e aceito os{" "}
                    <Link to="/termos" target="_blank" className="text-foreground underline underline-offset-4">
                      Termos de uso
                    </Link>{" "}
                    e a{" "}
                    <Link to="/privacidade" target="_blank" className="text-foreground underline underline-offset-4">
                      Política de privacidade
                    </Link>
                    .
                  </span>
                </label>
              )}

              {error && (
                <p role="alert" className="rounded-xl border border-banker/30 bg-banker/10 px-3.5 py-2.5 text-sm">
                  {error}
                </p>
              )}

              <Button type="submit" variant="cta" size="xl" className="w-full" disabled={busy}>
                {busy ? "Aguarde…" : tab === "entrar" ? "Entrar" : "Criar conta"}
              </Button>
            </form>

            {!isConfigured && (
              <p className="mt-4 rounded-xl border border-tie/25 bg-tie/10 px-3.5 py-2.5 text-center text-[13px] leading-relaxed text-foreground/90">
                Conexão pendente: o banco de dados ainda não foi ligado a esta plataforma.
              </p>
            )}
          </section>
        )}

        <ResponsibleFooter className="mt-8" />
      </div>
    </div>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-semibold tracking-wide text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}
