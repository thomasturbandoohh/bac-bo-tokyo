-- =====================================================================
-- Bac Bo Tokyo: banco de dados completo
-- Como aplicar: Supabase > SQL Editor > cole este arquivo inteiro > Run.
-- Pode ser executado mais de uma vez sem quebrar nada.
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ---------------------------------------------------------------------
-- 1. Tipos
-- ---------------------------------------------------------------------
do $$ begin
  create type public.app_role as enum ('admin', 'user');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.account_status as enum ('pending', 'approved', 'rejected', 'blocked');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- 2. Papéis (tabela separada do perfil, para ninguém se promover sozinho)
-- ---------------------------------------------------------------------
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

drop policy if exists "roles: ver o proprio ou admin" on public.user_roles;
create policy "roles: ver o proprio ou admin" on public.user_roles
  for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- ---------------------------------------------------------------------
-- 3. Perfis
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  email text not null,
  avatar_url text,
  status public.account_status not null default 'pending',
  access_until timestamptz,
  onboarding_done boolean not null default false,
  onboarding jsonb,
  sound_enabled boolean not null default true,
  vibration_enabled boolean not null default true,
  terms_accepted_at timestamptz,
  created_at timestamptz not null default now()
);
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
-- O usuário só altera estas colunas. Status, validade e nome ficam fora do alcance dele.
grant update (avatar_url, sound_enabled, vibration_enabled, onboarding, onboarding_done)
  on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

drop policy if exists "perfil: ver o proprio ou admin" on public.profiles;
create policy "perfil: ver o proprio ou admin" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "perfil: alterar o proprio" on public.profiles;
create policy "perfil: alterar o proprio" on public.profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Cria o perfil no cadastro. A PRIMEIRA conta criada vira administradora e já entra aprovada.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  _first boolean;
  _name text;
begin
  select not exists (select 1 from public.user_roles where role = 'admin') into _first;
  _name := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1)), 80);
  if char_length(_name) < 2 then _name := 'Usuário'; end if;

  insert into public.profiles (id, name, email, status, terms_accepted_at)
  values (new.id, _name, new.email,
          case when _first then 'approved'::public.account_status else 'pending'::public.account_status end,
          now())
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, case when _first then 'admin'::public.app_role else 'user'::public.app_role end)
  on conflict do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 4. Configurações da plataforma (manutenção e aviso)
-- ---------------------------------------------------------------------
create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  maintenance boolean not null default false,
  notice_active boolean not null default false,
  notice_emoji text not null default '📢',
  notice_text text not null default '' check (char_length(notice_text) <= 600),
  notice_updated_at timestamptz not null default now()
);
insert into public.app_settings (id) values (1) on conflict do nothing;
grant select, update on public.app_settings to authenticated;
grant all on public.app_settings to service_role;
alter table public.app_settings enable row level security;

drop policy if exists "config: todos logados leem" on public.app_settings;
create policy "config: todos logados leem" on public.app_settings
  for select to authenticated using (true);
drop policy if exists "config: admin altera" on public.app_settings;
create policy "config: admin altera" on public.app_settings
  for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- Quem pode ver sinais: admin sempre; usuário aprovado, dentro da validade e fora de manutenção.
create or replace function public.has_access()
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.has_role(auth.uid(), 'admin')
    or (
      exists (
        select 1 from public.profiles p
        where p.id = auth.uid()
          and p.status = 'approved'
          and (p.access_until is null or p.access_until > now())
      )
      and not (select maintenance from public.app_settings where id = 1)
    )
$$;
revoke execute on function public.has_access() from public, anon;
grant execute on function public.has_access() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 5. Robôs, estado da mesa e sinais (o que o usuário enxerga)
-- ---------------------------------------------------------------------
create table if not exists public.robots (
  slug text primary key,
  name text not null,
  provider text not null,
  enabled boolean not null default false,
  sort int not null default 0
);
insert into public.robots (slug, name, provider, enabled, sort) values
  ('bacbo', 'Bac Bo', 'Evolution', true, 1),
  ('megasicbac', 'Mega Sic Bac', 'Pragmatic', false, 2)
on conflict (slug) do nothing;
grant select, update on public.robots to authenticated;
grant all on public.robots to service_role;
alter table public.robots enable row level security;

drop policy if exists "robos: todos logados leem" on public.robots;
create policy "robos: todos logados leem" on public.robots
  for select to authenticated using (true);
drop policy if exists "robos: admin altera" on public.robots;
create policy "robos: admin altera" on public.robots
  for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

create table if not exists public.table_state (
  robot text primary key references public.robots (slug) on delete cascade,
  connected boolean not null default false,
  player_pct int not null default 0,
  banker_pct int not null default 0,
  tie_pct int not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.table_state (robot) values ('bacbo'), ('megasicbac') on conflict do nothing;
grant select on public.table_state to authenticated;
grant all on public.table_state to service_role;
alter table public.table_state enable row level security;

drop policy if exists "mesa: quem tem acesso le" on public.table_state;
create policy "mesa: quem tem acesso le" on public.table_state
  for select to authenticated using (public.has_access());

create table if not exists public.signals (
  id uuid primary key default gen_random_uuid(),
  robot text not null references public.robots (slug) on delete cascade,
  side text not null check (side in ('player', 'banker')),           -- nunca empate
  gale smallint not null default 0 check (gale in (0, 1)),           -- G1 no máximo
  status text not null default 'pending'
    check (status in ('pending', 'g1', 'win', 'win_g1', 'win_tie', 'loss')),
  created_at timestamptz not null default now(),
  bet_until timestamptz not null,
  settled_at timestamptz
);
create index if not exists signals_robot_created_idx on public.signals (robot, created_at desc);
grant select on public.signals to authenticated;
grant all on public.signals to service_role;
alter table public.signals enable row level security;

drop policy if exists "sinais: quem tem acesso le" on public.signals;
create policy "sinais: quem tem acesso le" on public.signals
  for select to authenticated using (public.has_access());

-- ---------------------------------------------------------------------
-- 6. Tabelas internas do robô. Ninguém lê pelo navegador:
--    sem permissões e sem políticas, só as funções abaixo tocam nelas.
-- ---------------------------------------------------------------------
create table if not exists public.table_rounds (
  id text primary key,
  outcome text not null check (outcome in ('player', 'banker', 'tie')),
  player_score int not null,
  banker_score int not null,
  player_dice int[] not null default '{}',
  banker_dice int[] not null default '{}',
  started_at timestamptz not null,
  settled_at timestamptz not null
);
create index if not exists table_rounds_settled_idx on public.table_rounds (settled_at desc);

create table if not exists public.signal_meta (
  signal_id uuid primary key references public.signals (id) on delete cascade,
  pattern text not null,                 -- padrão usado: nunca sai do servidor
  score numeric not null,
  trigger_round_id text not null unique,
  last_round_id text not null
);

create table if not exists public.worker_config (
  id int primary key default 1 check (id = 1),
  api_key text,                          -- chave da LynxMetrics: nunca volta inteira
  enabled boolean not null default false,
  worker_url text,
  worker_secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  lock_until timestamptz not null default now(),
  last_ok_at timestamptz,
  last_error text
);
insert into public.worker_config (id) values (1) on conflict do nothing;

revoke all on public.table_rounds, public.signal_meta, public.worker_config from anon, authenticated;
grant all on public.table_rounds, public.signal_meta, public.worker_config to service_role;
alter table public.table_rounds enable row level security;
alter table public.signal_meta enable row level security;
alter table public.worker_config enable row level security;

-- ---------------------------------------------------------------------
-- 7. Funções gerais
-- ---------------------------------------------------------------------
create or replace function public.server_time()
returns timestamptz language sql stable set search_path = public as $$ select now() $$;
revoke execute on function public.server_time() from public, anon;
grant execute on function public.server_time() to authenticated;

create or replace function public._require_admin()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Apenas o administrador pode fazer isso.' using errcode = '42501';
  end if;
end $$;
revoke execute on function public._require_admin() from public, anon;
grant execute on function public._require_admin() to authenticated;

-- ---------------------------------------------------------------------
-- 8. Painel admin: usuários
--    (não existe função para editar nome nem para ver ou trocar senha)
-- ---------------------------------------------------------------------
create or replace function public.admin_set_status(_user uuid, _status public.account_status)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  if _user = auth.uid() then raise exception 'Você não pode alterar a sua própria conta.'; end if;
  if public.has_role(_user, 'admin') then raise exception 'Não é possível alterar outro administrador.'; end if;
  update public.profiles set status = _status where id = _user;
end $$;

create or replace function public.admin_set_access_until(_user uuid, _until timestamptz)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  update public.profiles set access_until = _until where id = _user;
end $$;

create or replace function public.admin_delete_user(_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  if _user = auth.uid() then raise exception 'Você não pode excluir a sua própria conta.'; end if;
  if public.has_role(_user, 'admin') then raise exception 'Não é possível excluir outro administrador.'; end if;
  delete from auth.users where id = _user;
end $$;

create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  _day timestamptz := date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  perform public._require_admin();
  return jsonb_build_object(
    'active_users', (select count(*) from public.profiles
                     where status = 'approved' and (access_until is null or access_until > now())),
    'pending_users', (select count(*) from public.profiles where status = 'pending'),
    'signals_today', (select count(*) from public.signals where created_at >= _day),
    'wins_today', (select count(*) from public.signals
                   where created_at >= _day and status in ('win', 'win_g1', 'win_tie')),
    'losses_today', (select count(*) from public.signals where created_at >= _day and status = 'loss'),
    'wins_total', (select count(*) from public.signals where status in ('win', 'win_g1', 'win_tie')),
    'losses_total', (select count(*) from public.signals where status = 'loss')
  );
end $$;

-- ---------------------------------------------------------------------
-- 9. Painel admin: aba API (conexão com a mesa)
-- ---------------------------------------------------------------------
create or replace function public.kick_worker()
returns void language plpgsql security definer set search_path = public as $$
declare c public.worker_config;
begin
  select * into c from public.worker_config where id = 1;
  if c.enabled and c.api_key is not null and c.worker_url is not null then
    perform net.http_post(
      url := c.worker_url || '/api/public/robot-tick',
      body := '{}'::jsonb,
      headers := jsonb_build_object('content-type', 'application/json', 'x-worker-secret', c.worker_secret),
      timeout_milliseconds := 20000
    );
  end if;
end $$;
revoke execute on function public.kick_worker() from public, anon, authenticated;

create or replace function public.admin_api_status()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c public.worker_config;
begin
  perform public._require_admin();
  select * into c from public.worker_config where id = 1;
  return jsonb_build_object(
    'enabled', c.enabled and c.api_key is not null,
    'last4', case when c.api_key is null then null else right(c.api_key, 4) end,
    'connected', coalesce((select t.connected and t.updated_at > now() - interval '90 seconds'
                           from public.table_state t where t.robot = 'bacbo'), false),
    'last_error', c.last_error
  );
end $$;

-- Salva a chave (já testada pelo servidor do site) e liga a mesa.
create or replace function public.admin_api_save(_key text, _url text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  if _key is null or char_length(trim(_key)) < 8 or char_length(_key) > 300 then
    raise exception 'Chave inválida.';
  end if;
  if _url !~ '^https?://[^/]+$' then raise exception 'Endereço do site inválido.'; end if;
  update public.worker_config
     set api_key = trim(_key), enabled = true, worker_url = _url, last_error = null, lock_until = now()
   where id = 1;
  perform public.kick_worker();
end $$;

create or replace function public.admin_api_reconnect(_url text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  if _url !~ '^https?://[^/]+$' then raise exception 'Endereço do site inválido.'; end if;
  if (select api_key from public.worker_config where id = 1) is null then
    raise exception 'Nenhuma chave cadastrada.';
  end if;
  update public.worker_config
     set enabled = true, worker_url = _url, last_error = null, lock_until = now()
   where id = 1;
  perform public.kick_worker();
end $$;

create or replace function public.admin_api_disable()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public._require_admin();
  update public.worker_config set enabled = false where id = 1;
  update public.table_state set connected = false, updated_at = now() where robot = 'bacbo';
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'admin_set_status(uuid, public.account_status)', 'admin_set_access_until(uuid, timestamptz)',
    'admin_delete_user(uuid)', 'admin_stats()', 'admin_api_status()',
    'admin_api_save(text, text)', 'admin_api_reconnect(text)', 'admin_api_disable()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 10. Funções do robô. Só funcionam com o segredo interno, que fica
--     nesta base e é enviado pelo agendador direto ao servidor do site.
-- ---------------------------------------------------------------------
create or replace function public.worker_state(_secret text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c public.worker_config;
  _got int;
begin
  select * into c from public.worker_config where id = 1;
  if _secret is null or c.worker_secret is distinct from _secret then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if not c.enabled or c.api_key is null then
    return jsonb_build_object('enabled', false);
  end if;

  update public.worker_config set lock_until = now() + interval '25 seconds'
   where id = 1 and lock_until < now();
  get diagnostics _got = row_count;
  if _got = 0 then return jsonb_build_object('enabled', true, 'busy', true); end if;

  return jsonb_build_object(
    'enabled', true,
    'busy', false,
    'api_key', c.api_key,
    'now', now(),
    'last_ok_at', c.last_ok_at,
    'maintenance', (select maintenance from public.app_settings where id = 1),
    'robot_enabled', coalesce((select enabled from public.robots where slug = 'bacbo'), false),
    'active', (
      select to_jsonb(x) from (
        select s.id, s.side, s.gale, s.status, s.created_at, m.trigger_round_id, m.last_round_id
        from public.signals s join public.signal_meta m on m.signal_id = s.id
        where s.robot = 'bacbo' and s.status in ('pending', 'g1')
        order by s.created_at desc limit 1
      ) x),
    'last_settled', (
      select to_jsonb(x) from (
        select status, settled_at from public.signals
        where robot = 'bacbo' and settled_at is not null
        order by settled_at desc limit 1
      ) x),
    'rounds', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.settled_at) from (
        select id, outcome, player_score, banker_score, player_dice, banker_dice, started_at, settled_at
        from public.table_rounds order by settled_at desc limit 220
      ) r), '[]'::jsonb)
  );
end $$;

create or replace function public.worker_apply(_secret text, _p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  c public.worker_config;
  r jsonb;
  op jsonb;
  _id uuid;
begin
  select * into c from public.worker_config where id = 1;
  if _secret is null or c.worker_secret is distinct from _secret then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  for r in select * from jsonb_array_elements(coalesce(_p -> 'rounds', '[]'::jsonb)) loop
    insert into public.table_rounds (id, outcome, player_score, banker_score, player_dice, banker_dice, started_at, settled_at)
    values (
      r ->> 'id', r ->> 'outcome', (r ->> 'player_score')::int, (r ->> 'banker_score')::int,
      array(select jsonb_array_elements_text(r -> 'player_dice')::int),
      array(select jsonb_array_elements_text(r -> 'banker_dice')::int),
      (r ->> 'started_at')::timestamptz, (r ->> 'settled_at')::timestamptz
    )
    on conflict (id) do update set
      outcome = excluded.outcome, player_score = excluded.player_score, banker_score = excluded.banker_score,
      player_dice = excluded.player_dice, banker_dice = excluded.banker_dice;
  end loop;

  for op in select * from jsonb_array_elements(coalesce(_p -> 'ops', '[]'::jsonb)) loop
    if op ->> 'op' = 'settle' then
      update public.signals set
        status = op ->> 'status',
        gale = (op ->> 'gale')::smallint,
        bet_until = case when op ->> 'status' = 'g1'
                         then now() + ((op ->> 'bet_ms')::int * interval '1 millisecond')
                         else bet_until end,
        settled_at = case when op ->> 'status' in ('pending', 'g1') then null else now() end
      where id = (op ->> 'id')::uuid and status in ('pending', 'g1');
      update public.signal_meta set last_round_id = op ->> 'round_id'
      where signal_id = (op ->> 'id')::uuid;
    elsif op ->> 'op' = 'drop' then
      delete from public.signals where id = (op ->> 'id')::uuid and status in ('pending', 'g1');
    elsif op ->> 'op' = 'new' then
      if not exists (select 1 from public.signal_meta where trigger_round_id = op ->> 'round_id')
         and not exists (select 1 from public.signals where robot = 'bacbo' and status in ('pending', 'g1')) then
        insert into public.signals (robot, side, bet_until)
        values ('bacbo', op ->> 'side', now() + ((op ->> 'bet_ms')::int * interval '1 millisecond'))
        returning id into _id;
        insert into public.signal_meta (signal_id, pattern, score, trigger_round_id, last_round_id)
        values (_id, op ->> 'pattern', (op ->> 'score')::numeric, op ->> 'round_id', op ->> 'round_id');
      end if;
    end if;
  end loop;

  update public.table_state set
    connected = coalesce((_p ->> 'connected')::boolean, connected),
    player_pct = coalesce((_p -> 'percents' ->> 'player')::int, player_pct),
    banker_pct = coalesce((_p -> 'percents' ->> 'banker')::int, banker_pct),
    tie_pct = coalesce((_p -> 'percents' ->> 'tie')::int, tie_pct),
    updated_at = now()
  where robot = 'bacbo';

  update public.worker_config set
    lock_until = now(),
    last_ok_at = case when (_p ->> 'connected')::boolean then now() else last_ok_at end,
    last_error = _p ->> 'error'
  where id = 1;

  delete from public.table_rounds where settled_at < now() - interval '3 days';
end $$;

revoke execute on function public.worker_state(text) from public;
revoke execute on function public.worker_apply(text, jsonb) from public;
grant execute on function public.worker_state(text) to anon, authenticated, service_role;
grant execute on function public.worker_apply(text, jsonb) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- 11. Agendador: chama o robô a cada 10 segundos
-- ---------------------------------------------------------------------
select cron.schedule('bacbo-tokyo-tick', '10 seconds', $$select public.kick_worker()$$);

-- ---------------------------------------------------------------------
-- 12. Atualização ao vivo no navegador
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['signals', 'table_state', 'app_settings', 'robots', 'profiles'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 13. Fotos de perfil
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "avatars: leitura publica" on storage.objects;
create policy "avatars: leitura publica" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "avatars: enviar a propria" on storage.objects;
create policy "avatars: enviar a propria" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars: trocar a propria" on storage.objects;
create policy "avatars: trocar a propria" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars: apagar a propria" on storage.objects;
create policy "avatars: apagar a propria" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
