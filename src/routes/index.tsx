import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { Brand } from "@/components/Brand";
import { useSession } from "@/hooks/use-session";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/")({
  head: () => pageHead("Início", "Robô de sinais para Bac Bo ao vivo, com entradas em tempo real."),
  component: Index,
});

// A entrada do site só decide para onde ir: quem está conectado vai para os robôs, o resto para o login.
function Index() {
  const { ready, user } = useSession();
  const navigate = useNavigate();
  useEffect(() => {
    if (!ready) return;
    void navigate({ to: user ? "/robos" : "/entrar", replace: true });
  }, [ready, user, navigate]);

  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Brand size="lg" className="animate-fade" />
    </div>
  );
}
