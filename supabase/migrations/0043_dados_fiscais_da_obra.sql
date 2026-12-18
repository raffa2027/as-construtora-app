-- Regime (convencional, RET, SPE) e CNPJ próprio da obra ficam numa tabela só do administrador geral.
-- O engenheiro não lê. Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.dados_fiscais_obra (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
alter table public.dados_fiscais_obra enable row level security;
drop trigger if exists carimbar on public.dados_fiscais_obra;
create trigger carimbar before insert or update on public.dados_fiscais_obra for each row execute function public.carimbar();
drop policy if exists dados_fiscais_ler on public.dados_fiscais_obra;
drop policy if exists dados_fiscais_criar on public.dados_fiscais_obra;
drop policy if exists dados_fiscais_alterar on public.dados_fiscais_obra;
drop policy if exists dados_fiscais_apagar on public.dados_fiscais_obra;
create policy dados_fiscais_ler on public.dados_fiscais_obra for select to authenticated using (public.sou_admin());
create policy dados_fiscais_criar on public.dados_fiscais_obra for insert to authenticated with check (public.sou_admin());
create policy dados_fiscais_alterar on public.dados_fiscais_obra for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy dados_fiscais_apagar on public.dados_fiscais_obra for delete to authenticated using (public.sou_admin());
grant select, insert, update, delete on public.dados_fiscais_obra to authenticated;
grant select, insert, update, delete on public.dados_fiscais_obra to service_role;

-- Leva para a tabela nova o que já tinha sido salvo dentro da própria obra e tira de lá.
insert into public.dados_fiscais_obra (id, dados)
select id, jsonb_strip_nulls(jsonb_build_object('id', id, 'obraId', id, 'regime', dados -> 'regime', 'cnpjDaObra', dados -> 'cnpjDaObra'))
  from public.obras
 where dados ? 'regime'
on conflict (id) do nothing;

update public.obras set dados = dados - 'regime' - 'cnpjDaObra' where dados ? 'regime' or dados ? 'cnpjDaObra';
