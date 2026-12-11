-- Recebimentos dos pedidos de compra: cada entrega (com nota fiscal ou pedido de venda) e o encerramento do pedido.
-- Quem lança ou aprova pedidos registra; só quem aprova (administrador) exclui um registro.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.recebimentos_compra (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);

alter table public.recebimentos_compra enable row level security;
drop trigger if exists carimbar on public.recebimentos_compra;
create trigger carimbar before insert or update on public.recebimentos_compra for each row execute function public.carimbar();

drop policy if exists recebimentos_ler on public.recebimentos_compra;
drop policy if exists recebimentos_criar on public.recebimentos_compra;
drop policy if exists recebimentos_alterar on public.recebimentos_compra;
drop policy if exists recebimentos_apagar on public.recebimentos_compra;
create policy recebimentos_ler on public.recebimentos_compra for select to authenticated
  using ((select public.perfil_permite('pedidos', 'ver')) and public.atua_na_obra(obra_id));
create policy recebimentos_criar on public.recebimentos_compra for insert to authenticated
  with check (((select public.perfil_permite('pedidos', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id));
create policy recebimentos_alterar on public.recebimentos_compra for update to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id))
  with check ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));
create policy recebimentos_apagar on public.recebimentos_compra for delete to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));

grant select, insert, update, delete on public.recebimentos_compra to authenticated;
grant select, insert, update, delete on public.recebimentos_compra to service_role;
