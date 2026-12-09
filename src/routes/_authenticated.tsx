import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { AppSkeleton, BottomNav, NoticeModal, SignOutButton, StatusScreen } from "@/components/AppChrome";
import { Questionnaire } from "@/components/Questionnaire";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";

// A sessão mora no aparelho do usuário, então o portão decide no navegador:
// enquanto não sabe quem é, mostra só o esqueleto e nunca o conteúdo protegido.
export const Route = createFileRoute("/_authenticated")({
  component: Gate,
});

function Gate() {
  const { ready, user, profile, settings, failed, retry } = useSession();
  const navigate = useNavigate();

  useEffect(() => {
    if (ready && !user) void navigate({ to: "/entrar", replace: true });
  }, [ready, user, navigate]);

  if (failed) {
    return (
      <StatusScreen
        emoji="📡"
        title="Sem conexão"
        action={
          <div className="space-y-2.5">
            <Button variant="cta" size="xl" className="w-full" onClick={retry}>
              Tentar de novo
            </Button>
            <SignOutButton />
          </div>
        }
      >
        Não foi possível carregar a sua conta. Confira a internet e tente de novo.
      </StatusScreen>
    );
  }

  if (!ready || !user || !profile || !settings) return <AppSkeleton />;

  if (!profile.isAdmin) {
    if (settings.maintenance) {
      return (
        <StatusScreen emoji="🛠️" title="Em manutenção" action={<SignOutButton />}>
          Estamos fazendo ajustes na plataforma. Esta tela libera sozinha assim que a manutenção
          terminar.
        </StatusScreen>
      );
    }
    if (profile.status === "pending") {
      return (
        <StatusScreen emoji="⏳" title="Confirmação pendente" action={<SignOutButton />}>
          Sua conta foi criada. O administrador vai analisar e aprovar o seu acesso. Assim que for
          aprovada, esta tela libera sozinha.
        </StatusScreen>
      );
    }
    if (profile.status === "rejected") {
      return (
        <StatusScreen emoji="⛔" title="Cadastro não aprovado" action={<SignOutButton />}>
          O administrador não aprovou este cadastro. Se achar que foi engano, fale com ele.
        </StatusScreen>
      );
    }
    if (profile.status === "blocked") return <AppSkeleton />;
    if (profile.accessUntil && Date.parse(profile.accessUntil) <= Date.now()) {
      return (
        <StatusScreen emoji="🔒" title="Acesso encerrado" action={<SignOutButton />}>
          O seu acesso aos robôs terminou. Fale com o administrador para renovar.
        </StatusScreen>
      );
    }
  }

  if (!profile.onboardingDone) return <Questionnaire />;

  return (
    <>
      <NoticeModal />
      <div className="mx-auto w-full max-w-md px-5 pb-32 pt-7 md:max-w-3xl lg:max-w-5xl">
        <Outlet />
      </div>
      <BottomNav />
    </>
  );
}
