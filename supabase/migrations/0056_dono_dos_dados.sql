-- A&S Obras: banco compartilhado entre vários clientes, fase 1 (marcar o dono de cada dado).
--
-- Como executar: Supabase > SQL Editor > New query > cole tudo > Run.
-- Pode ser executado de novo sem estragar nada. Só acrescenta: não apaga nem altera o que já existe,
-- e o app continua funcionando como antes. A separação (um cliente não ver o outro) vem na fase 2.
-- NÃO cadastre um segundo cliente antes das fases 2 e 3.

-- ---------------------------------------------------------------- cópia dos dados antes da mudança

-- Fica no próprio banco, num espaço que o app não alcança. Só é feita na primeira vez.
do $$
declare
  t text;
begin
  if to_regnamespace('copia_antes_do_cliente') is not null then return; end if;
  create schema copia_antes_do_cliente;
  revoke all on schema copia_antes_do_cliente from public, anon, authenticated;
  for t in select tablename from pg_tables where schemaname = 'public' and tablename not like 'sinapi\_%' loop
    execute format('create table copia_antes_do_cliente.%I as table public.%I', t, t);
  end loop;
end
$$;

-- ---------------------------------------------------------------- clientes

create table if not exists public.clientes (
  id text primary key,
  nome text not null,
  criado_em timestamptz not null default now()
);

insert into public.clientes (id, nome) values ('cliente-1', 'A&S Construtora') on conflict (id) do nothing;

-- Sem nenhuma regra de acesso: o app ainda não lê nem escreve esta tabela.
alter table public.clientes enable row level security;
revoke all on public.clientes from anon, authenticated;
grant select, insert, update, delete on public.clientes to service_role;

-- ---------------------------------------------------------------- o dono em cada registro

-- A SINAPI fica de fora: é a mesma tabela para todos.
create or replace function public.tabelas_de_cliente() returns setof text
language sql stable security definer set search_path = '' as $$
  select tablename::text from pg_catalog.pg_tables
  where schemaname = 'public' and tablename <> 'clientes' and tablename not like 'sinapi\_%'
$$;
revoke all on function public.tabelas_de_cliente() from public, anon, authenticated;

-- O que já existe é do cliente 1. O padrão fixo preenche as linhas sem regravá-las.
do $$
declare
  t text;
begin
  for t in select public.tabelas_de_cliente() loop
    execute format('alter table public.%I add column if not exists cliente_id text not null default ''cliente-1'' references public.clientes (id)', t);
  end loop;
end
$$;

-- O cliente de quem está usando o app. Sem login (painel ou servidor) só há resposta enquanto existir um cliente só.
create or replace function public.cliente_atual() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select u.cliente_id from public.usuarios_app u where u.auth_id = auth.uid() limit 1),
    (select min(c.id) from public.clientes c having count(*) = 1)
  )
$$;
revoke all on function public.cliente_atual() from public, anon;
grant execute on function public.cliente_atual() to authenticated, service_role;

-- O dono não é escolhido pelo app: quem grava define, e depois não muda.
create or replace function public.fixar_cliente() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.cliente_id := old.cliente_id;
  elsif auth.uid() is not null then
    new.cliente_id := public.cliente_atual();
  end if;
  return new;
end
$$;

do $$
declare
  t text;
begin
  for t in select public.tabelas_de_cliente() loop
    execute format('alter table public.%I alter column cliente_id set default public.cliente_atual()', t);
    execute format('drop trigger if exists fixar_cliente on public.%I', t);
    execute format('create trigger fixar_cliente before insert or update on public.%I for each row execute function public.fixar_cliente()', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------- conferência

-- O resultado deve ser: tabelas_marcadas igual a tabelas_de_cliente, e clientes = 1.
select
  (select count(*) from public.tabelas_de_cliente()) as tabelas_de_cliente,
  (select count(*) from information_schema.columns where table_schema = 'public' and column_name = 'cliente_id') as tabelas_marcadas,
  (select count(*) from public.clientes) as clientes;
