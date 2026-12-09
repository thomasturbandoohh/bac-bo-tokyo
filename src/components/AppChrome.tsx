import { Link } from "@tanstack/react-router";
import { Bot, History, UserRound } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { Brand, ResponsibleFooter } from "@/components/Brand";
import { Emoji } from "@/components/Emoji";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";

const NAV = [
  { to: "/robos", label: "Robôs", icon: Bot },
  { to: "/historico", label: "Histórico", icon: History },
  { to: "/perfil", label: "Perfil", icon: UserRound },
] as const;

export function BottomNav() {
  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="glass grid w-full max-w-md grid-cols-3 rounded-2xl p-1.5">
        {NAV.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="press flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-semibold text-muted-foreground transition-colors"
            activeProps={{ className: "bg-foreground/8 text-foreground" }}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Tela inteira com um card central: pendente, manutenção, acesso encerrado. */
export function StatusScreen({
  emoji,
  title,
  children,
  action,
}: {
  emoji: string;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-8 px-5 py-10">
      <Brand size="sm" className="animate-rise" />
      <section
        className="glass w-full max-w-sm animate-rise rounded-3xl px-6 py-8 text-center"
        style={{ "--i": 1 } as React.CSSProperties}
      >
        <Emoji char={emoji} size={64} />
        <h1 className="mt-5 text-xl font-bold">{title}</h1>
        <div className="mt-2 text-sm leading-relaxed text-muted-foreground">{children}</div>
        {action && <div className="mt-6">{action}</div>}
      </section>
      <ResponsibleFooter />
    </div>
  );
}

export function SignOutButton() {
  const { signOut } = useSession();
  return (
    <Button variant="glass" size="xl" className="w-full" onClick={() => void signOut()}>
      Sair
    </Button>
  );
}

export function AppSkeleton() {
  return (
    <div className="mx-auto w-full max-w-md space-y-4 px-5 pt-10" aria-busy="true" aria-label="Carregando">
      <div className="skeleton h-7 w-40" />
      <div className="skeleton h-44 w-full" />
      <div className="skeleton h-60 w-full" />
    </div>
  );
}

/** Aviso do administrador: centralizado, emoji em cima, aparece uma vez por aviso. */
export function NoticeModal() {
  const { settings } = useSession();
  const notice = settings?.notice;
  const storageKey = "bbt-aviso-visto";
  const [seen, setSeen] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    setSeen(window.localStorage.getItem(storageKey));
  }, []);

  if (!notice?.active || !notice.text.trim() || seen === undefined || seen === notice.updatedAt) {
    return null;
  }
  const close = () => {
    window.localStorage.setItem(storageKey, notice.updatedAt);
    setSeen(notice.updatedAt);
  };
  return (
    <div
      className="fixed inset-0 z-[80] flex animate-fade items-center justify-center bg-background/80 px-5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aviso-titulo"
    >
      <div className="glass w-full max-w-sm animate-swap rounded-3xl px-6 py-8 text-center">
        <Emoji char={notice.emoji || "📢"} size={60} />
        <h2 id="aviso-titulo" className="mt-4 text-lg font-bold">
          Aviso
        </h2>
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
          {notice.text}
        </p>
        <Button variant="cta" size="xl" className="mt-6 w-full" onClick={close}>
          Entendi
        </Button>
      </div>
    </div>
  );
}
