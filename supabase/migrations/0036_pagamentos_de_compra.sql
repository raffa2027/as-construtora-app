-- Pagamentos do material ao fornecedor, por pedido de compra. Quem vê pedidos consulta; só quem aprova (administrador) lança, altera e exclui.
-- Os comprovantes ficam em obras/<obra>/pagamentos-compra/, que já seguem a regra das pastas das obras. Rode ANTES de abrir o app atualizado.
-- Pode repetir sem problema.

create table if not exists public.pagamentos_compra (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);

alter table public.pagamentos_compra enable row level security;
drop trigger if exists carimbar on public.pagamentos_compra;
create trigger carimbar before insert or update on public.pagamentos_compra for each row execute function public.carimbar();

drop policy if exists pag_compra_ler on public.pagamentos_compra;
drop policy if exists pag_compra_criar on public.pagamentos_compra;
drop policy if exists pag_compra_alterar on public.pagamentos_compra;
drop policy if exists pag_compra_apagar on public.pagamentos_compra;
create policy pag_compra_ler on public.pagamentos_compra for select to authenticated
  using ((select public.perfil_permite('pedidos', 'ver')) and public.atua_na_obra(obra_id));
create policy pag_compra_criar on public.pagamentos_compra for insert to authenticated
  with check ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));
create policy pag_compra_alterar on public.pagamentos_compra for update to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id))
  with check ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));
create policy pag_compra_apagar on public.pagamentos_compra for delete to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));

grant select, insert, update, delete on public.pagamentos_compra to authenticated;
grant select, insert, update, delete on public.pagamentos_compra to service_role;
