import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "@/components/LegalPage";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/termos")({
  head: () => pageHead("Termos de uso", "Regras de uso da plataforma Bac Bo Tokyo."),
  component: Terms,
});

function Terms() {
  return (
    <LegalPage title="Termos de uso" updated="dezembro de 2026">
      <section>
        <h2>1. O que é o Bac Bo Tokyo</h2>
        <p>
          O Bac Bo Tokyo é uma ferramenta de análise que acompanha a mesa de Bac Bo ao vivo e envia
          sinais de entrada. Não somos casa de apostas, não recebemos apostas e não movimentamos o seu
          dinheiro.
        </p>
      </section>
      <section>
        <h2>2. Maiores de 18 anos</h2>
        <p>O uso é proibido para menores de 18 anos. Ao criar a conta você declara ser maior de idade.</p>
      </section>
      <section>
        <h2>3. Sem garantia de resultado</h2>
        <p>
          Os sinais são análises do comportamento recente da mesa. Bac Bo é um jogo de azar: nenhum
          sinal garante ganho e resultados passados não garantem resultados futuros. Toda aposta é
          decisão e responsabilidade sua.
        </p>
      </section>
      <section>
        <h2>4. Jogo responsável</h2>
        <p>
          Aposte apenas o que você pode perder, defina limites e pare quando deixar de ser diversão.
          Se o jogo estiver causando problemas, procure ajuda especializada.
        </p>
      </section>
      <section>
        <h2>5. Sua conta</h2>
        <p>
          O acesso depende de aprovação do administrador e pode ter prazo de validade. A conta é
          pessoal e não pode ser compartilhada. O administrador pode recusar, bloquear ou excluir
          contas que descumpram estes termos.
        </p>
      </section>
      <section>
        <h2>6. Disponibilidade</h2>
        <p>
          A plataforma depende da mesa ao vivo e de serviços de terceiros. Podem ocorrer pausas,
          manutenções e períodos sem sinais.
        </p>
      </section>
      <section>
        <h2>7. Mudanças</h2>
        <p>
          Estes termos podem ser atualizados. O uso contínuo da plataforma significa que você aceita a
          versão em vigor.
        </p>
      </section>
    </LegalPage>
  );
}
