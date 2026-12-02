-- =====================================================================
--  Gestão de Microcrédito — base de dados (Supabase / PostgreSQL)
--  Como usar: Supabase → SQL Editor → New query → colar tudo → Run.
--  Pode ser executado de novo sem perder dados (cria só o que falta).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Perfis dos utilizadores (ligados ao login do Supabase) ----------
create table if not exists public.perfis (
  id      uuid primary key references auth.users(id) on delete cascade,
  nome    text not null default '',
  email   text not null default '',
  tel     text not null default '',
  papel   text not null default 'Agente' check (papel in ('Administrador','Agente','Consulta')),
  activo  boolean not null default false,
  criado  timestamptz not null default now()
);

-- ---------- Configuração (uma só linha) ----------
create table if not exists public.config (
  id     int primary key default 1 check (id = 1),
  dados  jsonb not null default '{}'::jsonb
);
insert into public.config (id, dados) values (1, '{}'::jsonb) on conflict (id) do nothing;

-- ---------- Numeração automática ----------
create sequence if not exists public.seq_emprestimo;
create sequence if not exists public.seq_recibo;

-- ---------- Clientes ----------
create table if not exists public.clientes (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  tel         text not null default '',
  email       text not null default '',
  doc         text not null default '',
  actividade  text not null default '',
  morada      text not null default '',
  notas       text not null default '',
  canal       text not null default 'whatsapp' check (canal in ('whatsapp','sms','email')),
  notif       boolean not null default true,
  criado      date not null default current_date
);

-- ---------- Empréstimos ----------
create table if not exists public.emprestimos (
  id          uuid primary key default gen_random_uuid(),
  num         text not null unique default ('EMP-' || lpad(nextval('public.seq_emprestimo')::text, 4, '0')),
  cliente_id  uuid not null references public.clientes(id) on delete restrict,
  valor       numeric(14,2) not null check (valor > 0),
  taxa        numeric(7,3)  not null default 0 check (taxa >= 0),
  metodo      text not null default 'flat' check (metodo in ('flat','decrescente')),
  freq        text not null default 'mensal' check (freq in ('semanal','quinzenal','mensal')),
  n           int  not null check (n between 1 and 240),
  inicio      date not null,
  proc        numeric(7,3) not null default 0,
  finalidade  text not null default '',
  estado      text not null default 'activo' check (estado in ('activo','cancelado')),
  criado      date not null default current_date,
  por         uuid default auth.uid() references public.perfis(id) on delete set null
);

-- ---------- Pagamentos ----------
create table if not exists public.pagamentos (
  id              uuid primary key default gen_random_uuid(),
  num             text not null unique default ('R-' || lpad(nextval('public.seq_recibo')::text, 4, '0')),
  emprestimo_id   uuid not null references public.emprestimos(id) on delete cascade,
  data            date not null default current_date,
  valor           numeric(14,2) not null check (valor > 0),
  multa           numeric(14,2) not null default 0 check (multa >= 0),
  metodo          text not null default 'Dinheiro',
  nota            text not null default '',
  por             uuid default auth.uid() references public.perfis(id) on delete set null,
  criado          timestamptz not null default now()
);

-- ---------- Caixa (capital, despesas, retiradas) ----------
create table if not exists public.caixa (
  id     uuid primary key default gen_random_uuid(),
  data   date not null default current_date,
  tipo   text not null check (tipo in ('capital','despesa','retirada')),
  valor  numeric(14,2) not null check (valor > 0),
  descr  text not null default '',
  por    uuid default auth.uid() references public.perfis(id) on delete set null
);

-- ---------- Avisos enviados aos clientes ----------
create table if not exists public.notificacoes (
  id             uuid primary key default gen_random_uuid(),
  t              timestamptz not null default now(),
  cliente_id     uuid references public.clientes(id) on delete cascade,
  emprestimo_id  uuid references public.emprestimos(id) on delete cascade,
  k              int,
  num            text not null default '',
  tipo           text not null,
  canal          text not null,
  automatico     boolean not null default false,
  por            uuid default auth.uid() references public.perfis(id) on delete set null
);

-- ---------- Registo de actividade ----------
create table if not exists public.logs (
  id    uuid primary key default gen_random_uuid(),
  t     timestamptz not null default now(),
  por   uuid default auth.uid() references public.perfis(id) on delete set null,
  acao  text not null
);

create index if not exists idx_emp_cliente on public.emprestimos(cliente_id);
create index if not exists idx_pag_emp     on public.pagamentos(emprestimo_id);
create index if not exists idx_not_emp     on public.notificacoes(emprestimo_id, k);
create index if not exists idx_logs_t      on public.logs(t desc);

-- =====================================================================
--  Funções de apoio às regras de acesso
-- =====================================================================
create or replace function public.meu_papel() returns text
language sql stable security definer set search_path = public as $$
  select papel from public.perfis where id = auth.uid() and activo
$$;

create or replace function public.sou_activo() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select activo from public.perfis where id = auth.uid()), false)
$$;

create or replace function public.posso_editar() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() in ('Administrador','Agente'), false)
$$;

create or replace function public.sou_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() = 'Administrador', false)
$$;

-- Novo login → cria o perfil. O primeiro utilizador fica Administrador activo;
-- os seguintes ficam à espera de aprovação de um administrador.
create or replace function public.novo_utilizador() returns trigger
language plpgsql security definer set search_path = public as $$
declare primeiro boolean;
begin
  perform pg_advisory_xact_lock(4242);
  select not exists (select 1 from public.perfis) into primeiro;
  insert into public.perfis (id, nome, email, papel, activo)
  values (new.id,
          coalesce(nullif(new.raw_user_meta_data->>'nome',''), split_part(new.email,'@',1)),
          coalesce(new.email,''),
          case when primeiro then 'Administrador' else 'Agente' end,
          primeiro)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists ao_criar_utilizador on auth.users;
create trigger ao_criar_utilizador after insert on auth.users
  for each row execute function public.novo_utilizador();

-- Impede que fique sem nenhum administrador activo.
create or replace function public.guardar_admin() returns trigger
language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.perfis where papel = 'Administrador' and activo) then
    raise exception 'Tem de existir pelo menos um administrador activo.';
  end if;
  return null;
end $$;

drop trigger if exists manter_admin on public.perfis;
create constraint trigger manter_admin after update or delete on public.perfis
  deferrable initially immediate for each row execute function public.guardar_admin();

-- Depois de importar dados antigos, acerta a numeração EMP-/R-.
create or replace function public.ajustar_numeracao() returns void
language plpgsql security definer set search_path = public as $$
declare me int; mr int;
begin
  if not public.sou_admin() then raise exception 'Apenas administradores.'; end if;
  select coalesce(max(nullif(regexp_replace(num,'\D','','g'),'')::int),0) into me from public.emprestimos;
  select coalesce(max(nullif(regexp_replace(num,'\D','','g'),'')::int),0) into mr from public.pagamentos;
  perform setval('public.seq_emprestimo', greatest(me,1), me > 0);
  perform setval('public.seq_recibo',     greatest(mr,1), mr > 0);
end $$;

-- Apagar todos os dados de operação (mantém utilizadores e definições).
create or replace function public.apagar_dados() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.sou_admin() then raise exception 'Apenas administradores.'; end if;
  delete from public.notificacoes where true;
  delete from public.pagamentos   where true;
  delete from public.emprestimos  where true;
  delete from public.clientes     where true;
  delete from public.caixa        where true;
  delete from public.logs         where true;
  perform setval('public.seq_emprestimo', 1, false);
  perform setval('public.seq_recibo', 1, false);
end $$;

grant execute on function public.ajustar_numeracao(), public.apagar_dados(),
  public.meu_papel(), public.sou_activo(), public.posso_editar(), public.sou_admin() to authenticated;
grant usage, select on sequence public.seq_emprestimo, public.seq_recibo to authenticated;

-- =====================================================================
--  Regras de acesso (Row Level Security)
--  Administrador: tudo · Agente: clientes, empréstimos, pagamentos, avisos
--  Consulta: só ver · Conta por aprovar: não vê nada
-- =====================================================================
alter table public.perfis        enable row level security;
alter table public.config        enable row level security;
alter table public.clientes      enable row level security;
alter table public.emprestimos   enable row level security;
alter table public.pagamentos    enable row level security;
alter table public.caixa         enable row level security;
alter table public.notificacoes  enable row level security;
alter table public.logs          enable row level security;

do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public'
           and tablename in ('perfis','config','clientes','emprestimos','pagamentos','caixa','notificacoes','logs')
  loop execute format('drop policy %I on public.%I', r.policyname, r.tablename); end loop;
end $$;

-- perfis
create policy perfis_ver     on public.perfis for select to authenticated using (id = auth.uid() or public.sou_activo());
create policy perfis_admin   on public.perfis for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy perfis_apagar  on public.perfis for delete to authenticated using (public.sou_admin() and id <> auth.uid());

-- config
create policy config_ver     on public.config for select to authenticated using (public.sou_activo());
create policy config_admin   on public.config for update to authenticated using (public.sou_admin()) with check (public.sou_admin());

-- clientes
create policy cli_ver        on public.clientes for select to authenticated using (public.sou_activo());
create policy cli_criar      on public.clientes for insert to authenticated with check (public.posso_editar());
create policy cli_editar     on public.clientes for update to authenticated using (public.posso_editar()) with check (public.posso_editar());
create policy cli_apagar     on public.clientes for delete to authenticated using (public.sou_admin());

-- empréstimos
create policy emp_ver        on public.emprestimos for select to authenticated using (public.sou_activo());
create policy emp_criar      on public.emprestimos for insert to authenticated with check (public.posso_editar());
create policy emp_editar     on public.emprestimos for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy emp_apagar     on public.emprestimos for delete to authenticated using (public.sou_admin());

-- pagamentos
create policy pag_ver        on public.pagamentos for select to authenticated using (public.sou_activo());
create policy pag_criar      on public.pagamentos for insert to authenticated with check (public.posso_editar());
create policy pag_apagar     on public.pagamentos for delete to authenticated using (public.sou_admin());

-- caixa
create policy cx_ver         on public.caixa for select to authenticated using (public.sou_activo());
create policy cx_criar       on public.caixa for insert to authenticated with check (public.sou_admin());
create policy cx_apagar      on public.caixa for delete to authenticated using (public.sou_admin());

-- avisos
create policy not_ver        on public.notificacoes for select to authenticated using (public.sou_activo());
create policy not_criar      on public.notificacoes for insert to authenticated with check (public.posso_editar());

-- registo
create policy log_ver        on public.logs for select to authenticated using (public.sou_activo());
create policy log_criar      on public.logs for insert to authenticated with check (public.sou_activo());

grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on all tables in schema public from anon;

-- =====================================================================
--  Actualizações em tempo real (todos vêem as alterações na hora)
-- =====================================================================
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['perfis','config','clientes','emprestimos','pagamentos','caixa','notificacoes','logs'] loop
      if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
