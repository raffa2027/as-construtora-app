-- Estoque inicial de obra nova (sobra de outra obra, doação): o engenheiro pede, o administrador aprova.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.entradas_estoque (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);
alter table public.entradas_estoque enable row level security;
drop trigger if exists carimbar on public.entradas_estoque;
create trigger carimbar before insert or update on public.entradas_estoque for each row execute function public.carimbar();
drop policy if exists entradas_estoque_ler on public.entradas_estoque;
drop policy if exists entradas_estoque_criar on public.entradas_estoque;
drop policy if exists entradas_estoque_alterar on public.entradas_estoque;
drop policy if exists entradas_estoque_apagar on public.entradas_estoque;
create policy entradas_estoque_ler on public.entradas_estoque for select to authenticated using (public.perfil_permite('pedidos', 'ver') and public.atua_na_obra(obra_id));
create policy entradas_estoque_criar on public.entradas_estoque for insert to authenticated with check ((public.perfil_permite('pedidos', 'lancar') or public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));
create policy entradas_estoque_alterar on public.entradas_estoque for update to authenticated using (public.perfil_permite('pedidos', 'aprovar') and public.atua_na_obra(obra_id)) with check (public.perfil_permite('pedidos', 'aprovar') and public.atua_na_obra(obra_id));
create policy entradas_estoque_apagar on public.entradas_estoque for delete to authenticated using (public.sou_admin());
grant select, insert, update, delete on public.entradas_estoque to authenticated;
grant select, insert, update, delete on public.entradas_estoque to service_role;
