-- Saídas do estoque da obra para uma etapa. Quem lança ou aprova pedidos registra; só quem aprova (administrador) exclui.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.saidas_estoque (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);

alter table public.saidas_estoque enable row level security;
drop trigger if exists carimbar on public.saidas_estoque;
create trigger carimbar before insert or update on public.saidas_estoque for each row execute function public.carimbar();

drop policy if exists saidas_ler on public.saidas_estoque;
drop policy if exists saidas_criar on public.saidas_estoque;
drop policy if exists saidas_alterar on public.saidas_estoque;
drop policy if exists saidas_apagar on public.saidas_estoque;
create policy saidas_ler on public.saidas_estoque for select to authenticated
  using ((select public.perfil_permite('pedidos', 'ver')) and public.atua_na_obra(obra_id));
create policy saidas_criar on public.saidas_estoque for insert to authenticated
  with check (((select public.perfil_permite('pedidos', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id));
create policy saidas_alterar on public.saidas_estoque for update to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id))
  with check ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));
create policy saidas_apagar on public.saidas_estoque for delete to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));

grant select, insert, update, delete on public.saidas_estoque to authenticated;
grant select, insert, update, delete on public.saidas_estoque to service_role;
