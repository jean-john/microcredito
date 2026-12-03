-- =====================================================================
--  JJ Microcrédito — base de dados (Supabase / PostgreSQL)  ·  versão 2
--  Como usar: Supabase → SQL Editor → New query → colar tudo → Run.
--  Pode ser executado de novo, as vezes que for preciso, sem perder dados:
--  cria o que falta e actualiza as regras. Quem tinha a versão 1 só tem de
--  o correr outra vez.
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
create sequence if not exists public.seq_pedido;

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
-- v2: gestão de risco
alter table public.clientes add column if not exists nascimento      date;
alter table public.clientes add column if not exists rendimento      numeric(14,2) not null default 0;
alter table public.clientes add column if not exists limite          numeric(14,2) not null default 0;
alter table public.clientes add column if not exists bloqueado       boolean not null default false;
alter table public.clientes add column if not exists motivo_bloqueio text not null default '';
alter table public.clientes add column if not exists fiador_nome     text not null default '';
alter table public.clientes add column if not exists fiador_tel      text not null default '';
alter table public.clientes add column if not exists fiador_doc      text not null default '';
alter table public.clientes add column if not exists fiador_relacao  text not null default '';
alter table public.clientes add column if not exists fiador_morada   text not null default '';

-- ---------- Pedidos de crédito (pedido → análise → aprovação → desembolso) ----------
create table if not exists public.pedidos (
  id              uuid primary key default gen_random_uuid(),
  num             text not null unique default ('PED-' || lpad(nextval('public.seq_pedido')::text, 4, '0')),
  cliente_id      uuid not null references public.clientes(id) on delete restrict,
  valor           numeric(14,2) not null check (valor > 0),
  taxa            numeric(7,3)  not null default 0 check (taxa >= 0),
  metodo          text not null default 'flat' check (metodo in ('flat','decrescente')),
  freq            text not null default 'mensal' check (freq in ('semanal','quinzenal','mensal')),
  n               int  not null check (n between 1 and 240),
  proc            numeric(7,3) not null default 0 check (proc >= 0),
  finalidade      text not null default '',
  garantia        text not null default '',
  garantia_valor  numeric(14,2) not null default 0,
  analise         text not null default '',
  parecer         text check (parecer in ('favoravel','desfavoravel')),
  estado          text not null default 'pendente' check (estado in ('pendente','aprovado','rejeitado','desembolsado','cancelado')),
  motivo          text not null default '',
  criado          timestamptz not null default now(),
  por             uuid default auth.uid() references public.perfis(id) on delete set null,
  analisado_por   uuid references public.perfis(id) on delete set null,
  decidido_por    uuid references public.perfis(id) on delete set null,
  decidido_em     timestamptz,
  emprestimo_id   uuid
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
alter table public.emprestimos add column if not exists pedido_id      uuid references public.pedidos(id) on delete set null;
alter table public.emprestimos add column if not exists garantia       text not null default '';
alter table public.emprestimos add column if not exists garantia_valor numeric(14,2) not null default 0;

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
-- v2: um pagamento nunca se apaga; anula-se, com motivo e autor
alter table public.pagamentos add column if not exists anulado        boolean not null default false;
alter table public.pagamentos add column if not exists anulado_por    uuid references public.perfis(id) on delete set null;
alter table public.pagamentos add column if not exists anulado_em     timestamptz;
alter table public.pagamentos add column if not exists motivo_anulacao text not null default '';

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

-- ---------- Documentos dos clientes (BI, fotos, contratos) ----------
create table if not exists public.documentos (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid not null references public.clientes(id) on delete cascade,
  nome        text not null,
  tipo        text not null default 'Outro',
  caminho     text not null unique,
  mime        text not null default '',
  tamanho     int  not null default 0,
  criado      timestamptz not null default now(),
  por         uuid default auth.uid() references public.perfis(id) on delete set null
);

-- ---------- Registo de actividade (mensagens legíveis) ----------
create table if not exists public.logs (
  id    uuid primary key default gen_random_uuid(),
  t     timestamptz not null default now(),
  por   uuid default auth.uid() references public.perfis(id) on delete set null,
  acao  text not null
);

-- ---------- Auditoria (cada alteração, com antes e depois; escrita só pela base de dados) ----------
create table if not exists public.auditoria (
  id         bigint generated always as identity primary key,
  t          timestamptz not null default now(),
  por        uuid,
  tabela     text not null,
  operacao   text not null,
  registo    text,
  antes      jsonb,
  depois     jsonb
);

create index if not exists idx_emp_cliente on public.emprestimos(cliente_id);
create index if not exists idx_pag_emp     on public.pagamentos(emprestimo_id);
create index if not exists idx_not_emp     on public.notificacoes(emprestimo_id, k);
create index if not exists idx_logs_t      on public.logs(t desc);
create index if not exists idx_ped_cli     on public.pedidos(cliente_id);
create index if not exists idx_doc_cli     on public.documentos(cliente_id);
create index if not exists idx_aud_t       on public.auditoria(t desc);

-- =====================================================================
--  Funções de apoio às regras de acesso
-- =====================================================================

-- Quem activou a verificação em dois passos (2FA) só tem acesso depois de a usar.
create or replace function public.aal_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;

create or replace function public.meu_papel() returns text
language sql stable security definer set search_path = public as $$
  select papel from public.perfis where id = auth.uid() and activo and public.aal_ok()
$$;

create or replace function public.sou_activo() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select activo from public.perfis where id = auth.uid()), false) and public.aal_ok()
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

-- Um utilizador só pode mudar o próprio nome e telefone, nunca o papel nem o estado.
create or replace function public.proteger_perfil() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.sou_admin() and (new.papel is distinct from old.papel or new.activo is distinct from old.activo
     or new.email is distinct from old.email or new.id is distinct from old.id) then
    raise exception 'Sem permissão para alterar papel ou estado.';
  end if;
  return new;
end $$;
drop trigger if exists perfil_protegido on public.perfis;
create trigger perfil_protegido before update on public.perfis for each row execute function public.proteger_perfil();

-- =====================================================================
--  Cálculo do total a devolver (igual ao da aplicação)
-- =====================================================================
create or replace function public.total_devido(p_valor numeric, p_taxa numeric, p_metodo text, p_freq text, p_n int)
returns numeric language plpgsql immutable as $$
declare per numeric; i numeric; pmt numeric;
begin
  per := case p_freq when 'semanal' then 52 when 'quinzenal' then 26 else 12 end;
  i := coalesce(p_taxa,0) / 100 * 12 / per;
  if p_metodo = 'decrescente' and i > 0 then
    pmt := p_valor * i / (1 - power(1 + i, -p_n));
    return round(pmt * p_n, 2);
  end if;
  return round(p_valor + round(p_valor * i, 2) * p_n, 2);
end $$;

-- Validação de cada pagamento antes de entrar.
create or replace function public.validar_pagamento() returns trigger
language plpgsql security definer set search_path = public as $$
declare e record; pago numeric; devido numeric;
begin
  select * into e from public.emprestimos where id = new.emprestimo_id;
  if e.estado <> 'activo' then raise exception 'Este empréstimo está cancelado: não recebe pagamentos.'; end if;
  if new.data > current_date + 1 then raise exception 'A data do pagamento não pode ser no futuro.'; end if;
  if new.data < e.inicio then raise exception 'A data do pagamento é anterior ao desembolso.'; end if;
  select coalesce(sum(valor),0) into pago from public.pagamentos where emprestimo_id = e.id and not anulado;
  devido := public.total_devido(e.valor, e.taxa, e.metodo, e.freq, e.n);
  if pago + new.valor > devido + 1 then
    raise exception 'O valor excede o que falta pagar (%).', round(devido - pago, 2);
  end if;
  new.anulado := false; new.anulado_por := null; new.anulado_em := null; new.motivo_anulacao := '';
  return new;
end $$;
drop trigger if exists pagamento_valido on public.pagamentos;
create trigger pagamento_valido before insert on public.pagamentos for each row execute function public.validar_pagamento();

-- =====================================================================
--  Acções controladas (só pela base de dados, com as regras todas)
-- =====================================================================

-- Analisar um pedido (nota e parecer).
create or replace function public.analisar_pedido(p_id uuid, p_analise text, p_parecer text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.posso_editar() then raise exception 'Sem permissão.'; end if;
  update public.pedidos set analise = coalesce(p_analise,''), parecer = nullif(p_parecer,''), analisado_por = auth.uid()
   where id = p_id and estado = 'pendente';
  if not found then raise exception 'Só se analisa um pedido pendente.'; end if;
end $$;

-- Aprovar ou rejeitar (só administradores).
create or replace function public.decidir_pedido(p_id uuid, p_aprovar boolean, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare p record; c record; quatro boolean;
begin
  if not public.sou_admin() then raise exception 'Só um administrador aprova ou rejeita pedidos.'; end if;
  select * into p from public.pedidos where id = p_id for update;
  if p.estado <> 'pendente' then raise exception 'Este pedido já foi decidido.'; end if;
  select coalesce((dados->>'quatroOlhos')::boolean, false) into quatro from public.config where id = 1;
  if quatro and p.por = auth.uid() then raise exception 'Regra dos quatro olhos: quem fez o pedido não o pode aprovar.'; end if;
  if p_aprovar then
    select * into c from public.clientes where id = p.cliente_id;
    if c.bloqueado then raise exception 'Cliente bloqueado: %', c.motivo_bloqueio; end if;
    if c.limite > 0 and p.valor > c.limite then raise exception 'O valor ultrapassa o limite de crédito do cliente (%).', c.limite; end if;
  elsif coalesce(trim(p_motivo),'') = '' then
    raise exception 'Indique o motivo da rejeição.';
  end if;
  update public.pedidos set estado = case when p_aprovar then 'aprovado' else 'rejeitado' end,
         motivo = coalesce(p_motivo,''), decidido_por = auth.uid(), decidido_em = now()
   where id = p_id;
end $$;

-- Desembolsar um pedido aprovado: cria o empréstimo.
create or replace function public.desembolsar(p_id uuid, p_inicio date) returns uuid
language plpgsql security definer set search_path = public as $$
declare p record; c record; novo uuid;
begin
  if not public.posso_editar() then raise exception 'Sem permissão.'; end if;
  select * into p from public.pedidos where id = p_id for update;
  if p.estado <> 'aprovado' then raise exception 'Só se desembolsa um pedido aprovado.'; end if;
  select * into c from public.clientes where id = p.cliente_id;
  if c.bloqueado then raise exception 'Cliente bloqueado: %', c.motivo_bloqueio; end if;
  if p_inicio is null or p_inicio > current_date + 30 or p_inicio < current_date - 30 then raise exception 'Data de desembolso inválida.'; end if;
  insert into public.emprestimos (cliente_id, valor, taxa, metodo, freq, n, inicio, proc, finalidade, garantia, garantia_valor, pedido_id, por)
  values (p.cliente_id, p.valor, p.taxa, p.metodo, p.freq, p.n, p_inicio, p.proc, p.finalidade, p.garantia, p.garantia_valor, p.id, auth.uid())
  returning id into novo;
  update public.pedidos set estado = 'desembolsado', emprestimo_id = novo where id = p_id;
  return novo;
end $$;

-- Cancelar um pedido ainda não desembolsado.
create or replace function public.cancelar_pedido(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if not public.posso_editar() then raise exception 'Sem permissão.'; end if;
  select * into p from public.pedidos where id = p_id for update;
  if p.estado not in ('pendente','aprovado') then raise exception 'Este pedido já não pode ser cancelado.'; end if;
  if p.por is distinct from auth.uid() and not public.sou_admin() then raise exception 'Só quem fez o pedido ou um administrador o pode cancelar.'; end if;
  update public.pedidos set estado = 'cancelado', motivo = coalesce(p_motivo,''), decidido_por = auth.uid(), decidido_em = now() where id = p_id;
end $$;

-- Anular um pagamento (fica registado, nunca se apaga).
create or replace function public.anular_pagamento(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.sou_admin() then raise exception 'Só um administrador anula pagamentos.'; end if;
  if coalesce(trim(p_motivo),'') = '' then raise exception 'Indique o motivo da anulação.'; end if;
  update public.pagamentos set anulado = true, anulado_por = auth.uid(), anulado_em = now(), motivo_anulacao = p_motivo
   where id = p_id and not anulado;
  if not found then raise exception 'Pagamento não encontrado ou já anulado.'; end if;
end $$;

-- Depois de importar dados antigos, acerta a numeração EMP-/R-/PED-.
create or replace function public.ajustar_numeracao() returns void
language plpgsql security definer set search_path = public as $$
declare me int; mr int; mp int;
begin
  if not public.sou_admin() then raise exception 'Apenas administradores.'; end if;
  select coalesce(max(nullif(regexp_replace(num,'\D','','g'),'')::int),0) into me from public.emprestimos;
  select coalesce(max(nullif(regexp_replace(num,'\D','','g'),'')::int),0) into mr from public.pagamentos;
  select coalesce(max(nullif(regexp_replace(num,'\D','','g'),'')::int),0) into mp from public.pedidos;
  perform setval('public.seq_emprestimo', greatest(me,1), me > 0);
  perform setval('public.seq_recibo',     greatest(mr,1), mr > 0);
  perform setval('public.seq_pedido',     greatest(mp,1), mp > 0);
end $$;

-- Apagar todos os dados de operação (mantém utilizadores, definições e auditoria).
create or replace function public.apagar_dados() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.sou_admin() then raise exception 'Apenas administradores.'; end if;
  delete from public.notificacoes where true;
  delete from public.documentos   where true;
  delete from public.pagamentos   where true;
  delete from public.emprestimos  where true;
  delete from public.pedidos      where true;
  delete from public.clientes     where true;
  delete from public.caixa        where true;
  delete from public.logs         where true;
  perform setval('public.seq_emprestimo', 1, false);
  perform setval('public.seq_recibo', 1, false);
  perform setval('public.seq_pedido', 1, false);
end $$;

-- =====================================================================
--  Auditoria automática
-- =====================================================================
create or replace function public.auditar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.auditoria (por, tabela, operacao, registo, antes, depois)
  values (auth.uid(), tg_table_name, tg_op,
          coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id', ''),
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['perfis','config','clientes','pedidos','emprestimos','pagamentos','caixa','documentos'] loop
    execute format('drop trigger if exists auditoria_%1$s on public.%1$I', t);
    execute format('create trigger auditoria_%1$s after insert or update or delete on public.%1$I for each row execute function public.auditar()', t);
  end loop;
end $$;

revoke execute on function public.auditar(), public.novo_utilizador(), public.validar_pagamento() from public, anon, authenticated;
grant execute on function public.ajustar_numeracao(), public.apagar_dados(), public.analisar_pedido(uuid,text,text),
  public.decidir_pedido(uuid,boolean,text), public.desembolsar(uuid,date), public.cancelar_pedido(uuid,text),
  public.anular_pagamento(uuid,text), public.total_devido(numeric,numeric,text,text,int),
  public.meu_papel(), public.sou_activo(), public.posso_editar(), public.sou_admin(), public.aal_ok() to authenticated;
grant usage, select on sequence public.seq_emprestimo, public.seq_recibo, public.seq_pedido to authenticated;

-- =====================================================================
--  Regras de acesso (Row Level Security)
--  Administrador: tudo · Agente: clientes, pedidos, pagamentos, avisos, documentos
--  Consulta: só ver · Conta por aprovar ou 2FA por confirmar: não vê nada
-- =====================================================================
alter table public.perfis        enable row level security;
alter table public.config        enable row level security;
alter table public.clientes      enable row level security;
alter table public.pedidos       enable row level security;
alter table public.emprestimos   enable row level security;
alter table public.pagamentos    enable row level security;
alter table public.caixa         enable row level security;
alter table public.notificacoes  enable row level security;
alter table public.documentos    enable row level security;
alter table public.logs          enable row level security;
alter table public.auditoria     enable row level security;

do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public'
           and tablename in ('perfis','config','clientes','pedidos','emprestimos','pagamentos','caixa','notificacoes','documentos','logs','auditoria')
  loop execute format('drop policy %I on public.%I', r.policyname, r.tablename); end loop;
end $$;

-- perfis
create policy perfis_ver     on public.perfis for select to authenticated using (id = auth.uid() or public.sou_activo());
create policy perfis_admin   on public.perfis for update to authenticated using (public.sou_admin() or id = auth.uid()) with check (public.sou_admin() or id = auth.uid());
create policy perfis_apagar  on public.perfis for delete to authenticated using (public.sou_admin() and id <> auth.uid());

-- config
create policy config_ver     on public.config for select to authenticated using (public.sou_activo());
create policy config_admin   on public.config for update to authenticated using (public.sou_admin()) with check (public.sou_admin());

-- clientes
create policy cli_ver        on public.clientes for select to authenticated using (public.sou_activo());
create policy cli_criar      on public.clientes for insert to authenticated with check (public.posso_editar() and not bloqueado);
create policy cli_editar     on public.clientes for update to authenticated using (public.posso_editar()) with check (public.posso_editar());
create policy cli_apagar     on public.clientes for delete to authenticated using (public.sou_admin());

-- pedidos (alterações só pelas funções acima)
create policy ped_ver        on public.pedidos for select to authenticated using (public.sou_activo());
create policy ped_criar      on public.pedidos for insert to authenticated with check (public.posso_editar() and estado = 'pendente' and por = auth.uid());

-- empréstimos (criados pelo desembolso; directamente só por administradores, p. ex. ao importar)
create policy emp_ver        on public.emprestimos for select to authenticated using (public.sou_activo());
create policy emp_criar      on public.emprestimos for insert to authenticated with check (public.sou_admin());
create policy emp_editar     on public.emprestimos for update to authenticated using (public.sou_admin()) with check (public.sou_admin());

-- pagamentos (nunca se apagam nem alteram; anulam-se pela função)
create policy pag_ver        on public.pagamentos for select to authenticated using (public.sou_activo());
create policy pag_criar      on public.pagamentos for insert to authenticated with check (public.posso_editar());

-- caixa
create policy cx_ver         on public.caixa for select to authenticated using (public.sou_activo());
create policy cx_criar       on public.caixa for insert to authenticated with check (public.sou_admin());
create policy cx_apagar      on public.caixa for delete to authenticated using (public.sou_admin());

-- avisos
create policy not_ver        on public.notificacoes for select to authenticated using (public.sou_activo());
create policy not_criar      on public.notificacoes for insert to authenticated with check (public.posso_editar());

-- documentos
create policy doc_ver        on public.documentos for select to authenticated using (public.sou_activo());
create policy doc_criar      on public.documentos for insert to authenticated with check (public.posso_editar());
create policy doc_apagar     on public.documentos for delete to authenticated using (public.sou_admin());

-- registo e auditoria
create policy log_ver        on public.logs for select to authenticated using (public.sou_activo());
create policy log_criar      on public.logs for insert to authenticated with check (public.sou_activo());
create policy aud_ver        on public.auditoria for select to authenticated using (public.sou_admin());

grant select, insert, update, delete on all tables in schema public to authenticated;
revoke update, delete on public.pagamentos, public.auditoria, public.logs, public.notificacoes from authenticated;
revoke insert on public.auditoria from authenticated;
revoke all on all tables in schema public from anon;

-- =====================================================================
--  Ficheiros dos documentos (Supabase Storage, pasta privada "documentos")
-- =====================================================================
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('documentos', 'documentos', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic','application/pdf'])
    on conflict (id) do update set public = false, file_size_limit = 10485760,
      allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic','application/pdf'];
    execute 'drop policy if exists mc_doc_ver on storage.objects';
    execute 'drop policy if exists mc_doc_criar on storage.objects';
    execute 'drop policy if exists mc_doc_apagar on storage.objects';
    execute $p$create policy mc_doc_ver on storage.objects for select to authenticated using (bucket_id = 'documentos' and public.sou_activo())$p$;
    execute $p$create policy mc_doc_criar on storage.objects for insert to authenticated with check (bucket_id = 'documentos' and public.posso_editar())$p$;
    execute $p$create policy mc_doc_apagar on storage.objects for delete to authenticated using (bucket_id = 'documentos' and public.sou_admin())$p$;
  end if;
end $$;

-- =====================================================================
--  Actualizações em tempo real (todos vêem as alterações na hora)
-- =====================================================================
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['perfis','config','clientes','pedidos','emprestimos','pagamentos','caixa','notificacoes','documentos','logs'] loop
      if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
