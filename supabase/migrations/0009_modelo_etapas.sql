-- Modelo de etapas da empresa: base do cronograma de toda obra nova.
-- Todos que entram leem; só o administrador geral altera. Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.modelo_etapas (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());

alter table public.modelo_etapas enable row level security;
drop trigger if exists carimbar on public.modelo_etapas;
create trigger carimbar before insert or update on public.modelo_etapas for each row execute function public.carimbar();

drop policy if exists modelo_etapas_ler on public.modelo_etapas;
drop policy if exists modelo_etapas_criar on public.modelo_etapas;
drop policy if exists modelo_etapas_alterar on public.modelo_etapas;
drop policy if exists modelo_etapas_apagar on public.modelo_etapas;
create policy modelo_etapas_ler on public.modelo_etapas for select to authenticated using (public.eu() is not null);
create policy modelo_etapas_criar on public.modelo_etapas for insert to authenticated with check (public.sou_admin());
create policy modelo_etapas_alterar on public.modelo_etapas for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy modelo_etapas_apagar on public.modelo_etapas for delete to authenticated using (public.sou_admin());

grant select, insert, update, delete on public.modelo_etapas to authenticated;
grant select, insert, update, delete on public.modelo_etapas to service_role;
