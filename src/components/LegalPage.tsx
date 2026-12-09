import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

import { Brand, ResponsibleFooter } from "@/components/Brand";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-8">
      <div className="flex items-center justify-between">
        <Link to="/entrar" className="press flex items-center gap-1.5 text-sm text-muted-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Voltar
        </Link>
        <Brand size="sm" />
      </div>
      <article className="glass mt-8 rounded-3xl p-6 sm:p-8">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-xs text-muted-foreground">Atualizado em {updated}</p>
        <div className="mt-6 space-y-5 text-sm leading-relaxed text-muted-foreground [&_h2]:mb-1.5 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-foreground">
          {children}
        </div>
      </article>
      <ResponsibleFooter className="mt-8" />
    </div>
  );
}
