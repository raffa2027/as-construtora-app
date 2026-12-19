-- Vendas por unidade: o laudo da Caixa (vistoria e validade) e a venda de cada apartamento (reserva, etapas, cliente, comissão).
-- Quem tem "vendas > ver" consulta; quem tem "vendas > lançar" (administrador e engenheiro) cria e altera, nas obras em que atua.
-- Os arquivos ficam em obras/<obra>/laudos e obras/<obra>/vendas, que já seguem a regra das pastas das obras.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.laudos_unidade (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);
create table if not exists public.vendas_unidade (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);

alter table public.laudos_unidade enable row level security;
alter table public.vendas_unidade enable row level security;
drop trigger if exists carimbar on public.laudos_unidade;
create trigger carimbar before insert or update on public.laudos_unidade for each row execute function public.carimbar();
drop trigger if exists carimbar on public.vendas_unidade;
create trigger carimbar before insert or update on public.vendas_unidade for each row execute function public.carimbar();

drop policy if exists laudos_ler on public.laudos_unidade;
drop policy if exists laudos_criar on public.laudos_unidade;
drop policy if exists laudos_alterar on public.laudos_unidade;
drop policy if exists laudos_apagar on public.laudos_unidade;
create policy laudos_ler on public.laudos_unidade for select to authenticated
  using ((select public.perfil_permite('vendas', 'ver')) and public.atua_na_obra(obra_id));
create policy laudos_criar on public.laudos_unidade for insert to authenticated
  with check ((select public.perfil_permite('vendas', 'lancar')) and public.atua_na_obra(obra_id));
create policy laudos_alterar on public.laudos_unidade for update to authenticated
  using ((select public.perfil_permite('vendas', 'lancar')) and public.atua_na_obra(obra_id))
  with check ((select public.perfil_permite('vendas', 'lancar')) and public.atua_na_obra(obra_id));
create policy laudos_apagar on public.laudos_unidade for delete to authenticated using (public.sou_admin());

drop policy if exists vendas_ler on public.vendas_unidade;
drop policy if exists vendas_criar on public.vendas_unidade;
drop policy if exists vendas_alterar on public.vendas_unidade;
drop policy if exists vendas_apagar on public.vendas_unidade;
create policy vendas_ler on public.vendas_unidade for select to authenticated
  using ((select public.perfil_permite('vendas', 'ver')) and public.atua_na_obra(obra_id));
create policy vendas_criar on public.vendas_unidade for insert to authenticated
  with check ((select public.perfil_permite('vendas', 'lancar')) and public.atua_na_obra(obra_id));
create policy vendas_alterar on public.vendas_unidade for update to authenticated
  using ((select public.perfil_permite('vendas', 'lancar')) and public.atua_na_obra(obra_id))
  with check ((select public.perfil_permite('vendas', 'lancar')) and public.atua_na_obra(obra_id));
create policy vendas_apagar on public.vendas_unidade for delete to authenticated using (public.sou_admin());

grant select, insert, update, delete on public.laudos_unidade to authenticated;
grant select, insert, update, delete on public.laudos_unidade to service_role;
grant select, insert, update, delete on public.vendas_unidade to authenticated;
grant select, insert, update, delete on public.vendas_unidade to service_role;

-- O perfil Engenheiro passa a ver e lançar vendas.
update public.perfis
   set dados = jsonb_set(jsonb_set(dados, '{permissoes,vendas,ver}', 'true'::jsonb, true), '{permissoes,vendas,lancar}', 'true'::jsonb, true)
 where dados ->> 'codigo' = 'engenheiro';
