import { createFileRoute } from "@tanstack/react-router";

import { LegalPage } from "@/components/LegalPage";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/privacidade")({
  head: () => pageHead("Política de privacidade", "Como o Bac Bo Tokyo trata os seus dados."),
  component: Privacy,
});

function Privacy() {
  return (
    <LegalPage title="Política de privacidade" updated="dezembro de 2026">
      <section>
        <h2>1. Dados que guardamos</h2>
        <p>
          Nome, e-mail, foto de perfil (se você enviar), as respostas do questionário inicial, suas
          preferências de som e vibração e a situação da sua conta. A senha é guardada de forma
          cifrada: nem o administrador consegue ver ou alterar.
        </p>
      </section>
      <section>
        <h2>2. Para que usamos</h2>
        <p>
          Para criar e proteger a sua conta, liberar o acesso aos robôs e entender o perfil de quem usa
          a plataforma.
        </p>
      </section>
      <section>
        <h2>3. Quem vê os seus dados</h2>
        <p>
          O administrador da plataforma vê nome, e-mail, foto e situação da conta para aprovar,
          bloquear ou definir a validade do acesso. Não vendemos nem compartilhamos seus dados com
          anunciantes.
        </p>
      </section>
      <section>
        <h2>4. Serviços de terceiros</h2>
        <p>
          As contas e os dados ficam armazenados no Supabase. As fontes vêm do Google Fonts e as
          imagens dos emojis vêm do jsDelivr: ao carregar a página, o seu navegador se conecta a esses
          serviços, que recebem o seu endereço IP.
        </p>
      </section>
      <section>
        <h2>5. O que fica no seu aparelho</h2>
        <p>
          Guardamos no armazenamento do navegador a sua sessão (para você continuar conectado) e o
          registro de qual aviso você já leu. Não usamos cookies de publicidade.
        </p>
      </section>
      <section>
        <h2>6. Seus direitos</h2>
        <p>
          Você pode pedir a correção ou a exclusão da sua conta e dos seus dados falando com o
          administrador da plataforma.
        </p>
      </section>
    </LegalPage>
  );
}
