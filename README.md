# Bac Bo Tokyo

Ideia do usuário (palavras dele): "O meu projeto basicamente é um robô de sinais, um robô que manda sinais pra você." Nome da plataforma: **Bac Bo Tokyo**. "Agora cria o nosso próprio, a configuração do supabase deixa pra depois, mas deixa ela bem organizado, por favor não me decepcione."

Toda a interface em português do Brasil.

## Locked (seguir exatamente)

**Backend e hospedagem**: o usuário vai usar o próprio projeto Supabase dele, conectado depois ("a configuração do supabase deixa pra depois"), e vai publicar na Vercel ("eu vou publicar ele lá na Vercel"). Organize o código para isso: supabase client lendo `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`, migrations SQL e edge functions em `supabase/`, prontos para aplicar quando o Supabase for conectado.

**Fluxo do usuário**
1. Ao entrar, não aparecem os cards: vai para a tela de login com "Criar conta" e "Entrar". Criar conta pede nome, e-mail e senha + caixa obrigatória "Li e aceito os Termos de uso e a Política de privacidade".
2. Depois de criar conta aparece um card: confirmação pendente, o ADM vai analisar e aprovar.
3. Depois que o admin aprova, o usuário passa por um questionário de 5 etapas com uma barra de progresso no topo que vai enchendo a cada etapa: (1) Experiência: "Você já joga Bac Bo?" (nunca, às vezes, todo dia); (2) Casa de apostas: qual plataforma usa (lista + outra); (3) Banca: quanto costuma separar (faixas); (4) Perfil de jogo: conservador, moderado, agressivo; (5) Termos de uso + aviso de jogo responsável (+18). Confete ao terminar.
4. Tela de escolha do robô com só 2 cards, sem menu de três pontinhos: **Bac Bo – Evolution** (disponível) e **Mega Sic Bac – Pragmatic** (indisponível). Manter as mesmas imagens dos cards do print de referência (recortar do print anexado). Ao clicar no Bac Bo: animação de carregamento caprichada (logo "BAC BO" se montando e a linha "• LIVE" se preenchendo) e depois o dashboard.
5. Dashboard igual ao print de referência, mas melhor, com animações e cards bons, e sem aquele logo do topo. Barras JOGADOR (azul), EMPATE (amarelo, círculo central), CASA (vermelho), que sobem e descem suavemente conforme os resultados reais recentes da mesa. Navegação inferior: Robôs, Histórico, Perfil.

**Card do robô: estados**
1. Analisando: emoji de robô 🤖, título "Aguarde" e descrição alternando suave entre "Analisando a mesa…", "Analisando padrões…" e "Analisando possível entrada…". Barra fina de carregamento infinito, lisa e suave, sem bolinhas brilhantes. Nunca mostrar quantas rodadas está analisando ("vai aparecer muito amador").
2. "Entrando…" por alguns segundos (3–5 s) quando um padrão se forma.
3. "Entrada confirmada": apostar no AZUL (🔵 Jogador) ou VERMELHO (🔴 Casa), com mini-card "🟡 Proteção do empate" embaixo (sem valor de aposta). Barra pequena que esvazia mostrando o tempo para apostar. Brilho leve pulsando.
4. Quando a barra zera: "Aguarde o resultado da mesa…".
5. Resultado → popup. No G1 o card volta ao passo 3 com "G1 🔁 Repita a entrada". Depois volta a analisar.
- Nunca mandar apostar no empate. Robô de 1 gale (G1 no máximo). **Empate conta sempre como WIN.**
- Nunca revelar a estratégia/padrão usado ("isso fica no código, o bot não pode revelar").
- Quando a API cair ou estiver desligada, o card mostra "Mesa desconectada", nunca a palavra "API".
- Não mostrar horário de funcionamento nem "acerto das últimas 24h".

**Popups** (card de vidro escuro que desce do topo, emoji grande estilo Apple, título em negrito + descrição pequena, linha fina colorida que esvazia, some em uns 4 s, entra e sai suave, vibração curta):
- ✅ WIN: "Entrada bateu no 🔵 Azul" / "no 🔴 Vermelho"
- 🟡 WIN Empate: "A proteção pagou"
- 🔁 G1: "Faça o G1, repita a entrada no 🔵 Azul"
- ❌ LOSS: "Entrada não bateu"
- 🔒 Acesso bloqueado: "Sua conta foi bloqueada pelo administrador" (desconecta o usuário)
- 🛠️ Em manutenção
Emojis estilo Apple renderizados como imagem, para aparecerem iguais no Android. Sem notificações push.

**Origem dos sinais**: API da LynxMetrics, Bac Bo Live (base `https://api.lynxmetrics.com/v1/bacbo-live`, header `x-api-key`, endpoints `/latest`, histórico e `/stream`, cada rodada com `id`, `outcome` player/banker/tie, dados e soma de cada lado, multiplicador do empate; docs: https://lynxmetrics.com/en/docs/bacbo-live). O robô lê as rodadas ao vivo e o histórico no servidor e testa vários padrões ao mesmo tempo: Xadrez, Quebra do Xadrez, Surf, Quebra do Surf, Parzinho, Trinca, 3-1-3, 2-1-2, Rampa, Espelho, Pós-empate, Soma alta, Soma baixa, Diferença dos dados, Dominância, Retorno à média, e mais. Cada padrão ganha uma nota pelo quanto vem pagando nas rodadas recentes. Só sai entrada quando o melhor padrão passa da nota mínima e não há outro forte no sentido contrário. Sem entradas forçadas. A entrada sai logo após o resultado chegar, no início da janela de apostas da rodada seguinte. Rodadas reais ficam ocultas para o usuário. Sem envio manual de sinais. WIN/G1/LOSS são marcados automaticamente pelo resultado real.

**Histórico**: sinais enviados com WIN, WIN no G1, WIN Empate ou LOSS, em bolinhas azul/vermelho/amarelo estilo roadmap da mesa.

**Perfil**: trocar foto, ver as informações, som e vibração liga/desliga, sair.

**Painel admin**
- Usuários: aprovar ou recusar pendentes, bloquear, desbloquear, excluir, definir validade do acesso. **Não** dá para editar nome nem ver/alterar senha ("isso é confidencial deles").
- Aba **API**, com ícone de API: desligado mostra o card "Conectar mesa" com campo da chave e botão Ligar. Ligado: o card de ligar some e aparecem "Alterar chave" (chave mascarada em pontinhos, só os 4 últimos caracteres) e "Reconectar". A chave fica guardada só no servidor e nunca volta inteira para o navegador. O usuário configura a API pela plataforma, não no Supabase.
- Status da mesa: conectada/desconectada.
- Robôs: ligar/desligar Bac Bo e Mega Sic Bac.
- Avisos: mensagem que aparece para todos, centralizada e profissional, com emoji em cima.
- Estatísticas: usuários ativos, pendentes, sinais do dia, taxa de acerto real.
- Modo manutenção: desliga tudo, e os usuários veem só a tela "Em manutenção" até desativar.
- Recusado pelo usuário: gráfico de sinais por dia, lista de usuários que vencem, validade visível para o usuário, notificações push, animação de dados.

**Visual**: escuro, igual às referências mas melhor. Referência do site do próprio usuário (bacbolive.vercel.app): título "BAC BO" espaçado com a linha "• LIVE" em azul/amarelo/vermelho, card de vidro escuro, botão em gradiente vermelho, fontes Sora + Manrope, rodapé "Jogue com responsabilidade · Proibido para menores de 18 anos". Animações discretas: transições deslizando e esmaecendo, cards entrando em sequência, botões que afundam no toque, carregamento em esqueleto. Brilho leve, "não muito". Layout para celular, tablet e computador.

**Fundo do login**: a foto de dados anexada é só referência de clima. Ela tem marca d'água de uma fotógrafa ("GINA DUARTE") e **não deve ser usada**. Gere uma imagem nova no mesmo clima (dados brancos caindo, preto e branco, sem marca d'água), mostrada só na parte de cima da tela e se dissolvendo em preto embaixo, para não atrapalhar os cards.

## Open (o builder decide)
Arquitetura, schema, RLS, papel de admin, como o worker do robô roda no Supabase (cron/edge function), detalhes do motor e notas, estados vazios e de erro, acessibilidade, layouts de tablet/desktop.

Build a real working app, not a clickable prototype; the screenshots show layout, content and look and are never code to copy. Walk through each flow as its user would and design what the pictures leave out. At the end, tell the user exactly what's left to connect (their Supabase project, the env vars for Vercel, the LynxMetrics key via the admin API tab) and how the first admin account is created.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/35c7418d-3f1c-4d6a-859d-1f29322938ff).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
