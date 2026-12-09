# Supabase do Bac Bo Tokyo

Tudo o que o banco precisa está em `sql/001_bacbo_tokyo.sql`.

## Passo a passo

1. Crie o projeto no Supabase.
2. **SQL Editor** > cole o arquivo `sql/001_bacbo_tokyo.sql` inteiro > **Run**.
   Pode rodar de novo sem problema.
3. **Authentication > Sign In / Providers > Email**: desligue **Confirm email**
   (quem libera o acesso é o administrador, pelo painel).
4. **Authentication > URL Configuration**: coloque o endereço do site em **Site URL**.
5. **Project Settings > API**: copie a **URL** e a chave **publishable** (ou anon) e cadastre
   na Vercel como `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`. Publique de novo.
6. Abra o site e crie a sua conta: **a primeira conta criada vira administradora**.
7. No site: Perfil > Painel do administrador > aba **API** > cole a chave da LynxMetrics > **Ligar**.
   Faça isso pelo endereço definitivo do site: é esse endereço que o agendador passa a chamar.

## O que o arquivo cria

| Parte | Para quê |
| --- | --- |
| `profiles`, `user_roles` | Contas, situação (pendente, ativo, recusado, bloqueado), validade e papel de admin |
| `app_settings` | Modo manutenção e aviso para todos |
| `robots`, `table_state`, `signals` | O que o usuário vê: robôs, barras da mesa e sinais |
| `table_rounds`, `signal_meta`, `worker_config` | Internas: rodadas reais, padrão de cada sinal e a chave da mesa. Ninguém lê pelo navegador |
| `admin_*` | Ações do painel. Não existe função para editar nome nem para ver ou trocar senha |
| `worker_state`, `worker_apply` | Usadas pelo servidor do site, só com o segredo interno |
| agendador `bacbo-tokyo-tick` | A cada 10 s chama `/api/public/robot-tick` no site |
| bucket `avatars` | Fotos de perfil |

## Como o robô roda

O agendador do Supabase (pg_cron + pg_net) chama o site a cada 10 segundos com um segredo
que só existe no banco. O site espera a próxima rodada da mesa, marca WIN / G1 / LOSS,
decide se há entrada e grava tudo de volta. O navegador recebe as mudanças ao vivo.

Não são usadas Edge Functions: a lógica do servidor mora no próprio site
(`src/lib/robot/` e `src/routes/api/public/robot-tick.ts`).
