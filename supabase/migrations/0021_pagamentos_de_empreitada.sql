-- Pagamentos das empreitadas de mão de obra. Quem vê pedidos consulta; só quem aprova (administrador) lança, altera e exclui.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.pagamentos_empreitada (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);

alter table public.pagamentos_empreitada enable row level security;
drop trigger if exists carimbar on public.pagamentos_empreitada;
create trigger carimbar before insert or update on public.pagamentos_empreitada for each row execute function public.carimbar();

drop policy if exists pag_empreitada_ler on public.pagamentos_empreitada;
drop policy if exists pag_empreitada_criar on public.pagamentos_empreitada;
drop policy if exists pag_empreitada_alterar on public.pagamentos_empreitada;
drop policy if exists pag_empreitada_apagar on public.pagamentos_empreitada;
create policy pag_empreitada_ler on public.pagamentos_empreitada for select to authenticated
  using ((select public.perfil_permite('pedidos', 'ver')) and public.atua_na_obra(obra_id));
create policy pag_empreitada_criar on public.pagamentos_empreitada for insert to authenticated
  with check ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));
create policy pag_empreitada_alterar on public.pagamentos_empreitada for update to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id))
  with check ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));
create policy pag_empreitada_apagar on public.pagamentos_empreitada for delete to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));

grant select, insert, update, delete on public.pagamentos_empreitada to authenticated;
grant select, insert, update, delete on public.pagamentos_empreitada to service_role;
