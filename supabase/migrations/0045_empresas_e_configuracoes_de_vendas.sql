-- Empresas que vendem e recebem (construtora, SPEs, filiais do RET) com as contas bancárias de cada uma, e as configurações padrão de vendas (juros e multa).
-- Quem tem "vendas > ver" consulta (o engenheiro escolhe o credor e a conta do valor extra); só o administrador geral cria, altera e apaga.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.empresas (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
create table if not exists public.configuracoes_vendas (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());

alter table public.empresas enable row level security;
alter table public.configuracoes_vendas enable row level security;
drop trigger if exists carimbar on public.empresas;
create trigger carimbar before insert or update on public.empresas for each row execute function public.carimbar();
drop trigger if exists carimbar on public.configuracoes_vendas;
create trigger carimbar before insert or update on public.configuracoes_vendas for each row execute function public.carimbar();

drop policy if exists empresas_ler on public.empresas;
drop policy if exists empresas_criar on public.empresas;
drop policy if exists empresas_alterar on public.empresas;
drop policy if exists empresas_apagar on public.empresas;
create policy empresas_ler on public.empresas for select to authenticated using ((select public.perfil_permite('vendas', 'ver')));
create policy empresas_criar on public.empresas for insert to authenticated with check (public.sou_admin());
create policy empresas_alterar on public.empresas for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy empresas_apagar on public.empresas for delete to authenticated using (public.sou_admin());

drop policy if exists config_vendas_ler on public.configuracoes_vendas;
drop policy if exists config_vendas_criar on public.configuracoes_vendas;
drop policy if exists config_vendas_alterar on public.configuracoes_vendas;
drop policy if exists config_vendas_apagar on public.configuracoes_vendas;
create policy config_vendas_ler on public.configuracoes_vendas for select to authenticated using ((select public.perfil_permite('vendas', 'ver')));
create policy config_vendas_criar on public.configuracoes_vendas for insert to authenticated with check (public.sou_admin());
create policy config_vendas_alterar on public.configuracoes_vendas for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy config_vendas_apagar on public.configuracoes_vendas for delete to authenticated using (public.sou_admin());

grant select, insert, update, delete on public.empresas to authenticated;
grant select, insert, update, delete on public.empresas to service_role;
grant select, insert, update, delete on public.configuracoes_vendas to authenticated;
grant select, insert, update, delete on public.configuracoes_vendas to service_role;
