-- Tabela SINAPI (Goiás, com desoneração), importada todo mês pelo administrador dentro do app.
-- Quem pode ver o orçamento consulta; só o administrador geral grava. Rode ANTES de usar a tela "Tabela SINAPI". Pode repetir sem problema.

create table if not exists public.sinapi_referencia (
  mes text primary key,
  uf text not null default 'GO',
  situacao text not null default 'importando' check (situacao in ('importando', 'pronta')),
  atual boolean not null default false,
  insumos integer not null default 0,
  composicoes integer not null default 0,
  importado_em timestamptz not null default now(),
  importado_por uuid default auth.uid()
);

create table if not exists public.sinapi_item (
  mes text not null references public.sinapi_referencia(mes) on delete cascade,
  tipo text not null check (tipo in ('insumo', 'composicao')),
  codigo text not null,
  descricao text not null,
  busca text not null,
  unidade text not null default '',
  classe text not null default '',
  preco numeric(16, 4),
  material numeric(16, 4) not null default 0,
  mao_de_obra numeric(16, 4) not null default 0,
  equipamento numeric(16, 4) not null default 0,
  outros numeric(16, 4) not null default 0,
  itens_sem_preco integer not null default 0,
  primary key (mes, tipo, codigo)
);

create index if not exists sinapi_item_busca on public.sinapi_item (mes, tipo);

alter table public.sinapi_referencia enable row level security;
alter table public.sinapi_item enable row level security;

drop policy if exists sinapi_referencia_ler on public.sinapi_referencia;
drop policy if exists sinapi_referencia_criar on public.sinapi_referencia;
drop policy if exists sinapi_referencia_alterar on public.sinapi_referencia;
drop policy if exists sinapi_referencia_apagar on public.sinapi_referencia;
create policy sinapi_referencia_ler on public.sinapi_referencia for select to authenticated using (public.perfil_permite('orcamento', 'ver'));
create policy sinapi_referencia_criar on public.sinapi_referencia for insert to authenticated with check (public.sou_admin());
create policy sinapi_referencia_alterar on public.sinapi_referencia for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy sinapi_referencia_apagar on public.sinapi_referencia for delete to authenticated using (public.sou_admin());

drop policy if exists sinapi_item_ler on public.sinapi_item;
drop policy if exists sinapi_item_criar on public.sinapi_item;
drop policy if exists sinapi_item_alterar on public.sinapi_item;
drop policy if exists sinapi_item_apagar on public.sinapi_item;
create policy sinapi_item_ler on public.sinapi_item for select to authenticated using (public.perfil_permite('orcamento', 'ver'));
create policy sinapi_item_criar on public.sinapi_item for insert to authenticated with check (public.sou_admin());
create policy sinapi_item_alterar on public.sinapi_item for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy sinapi_item_apagar on public.sinapi_item for delete to authenticated using (public.sou_admin());

grant select, insert, update, delete on public.sinapi_referencia to authenticated;
grant select, insert, update, delete on public.sinapi_item to authenticated;
grant select, insert, update, delete on public.sinapi_referencia to service_role;
grant select, insert, update, delete on public.sinapi_item to service_role;

-- Só vira o mês "atual" se todos os itens chegaram: confere as contagens antes de trocar.
create or replace function public.sinapi_publicar(p_mes text, p_insumos integer, p_composicoes integer) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_insumos integer;
  v_composicoes integer;
begin
  if not public.sou_admin() then
    raise exception 'Só o administrador geral publica a tabela SINAPI.';
  end if;
  select count(*) into v_insumos from public.sinapi_item where mes = p_mes and tipo = 'insumo';
  select count(*) into v_composicoes from public.sinapi_item where mes = p_mes and tipo = 'composicao';
  if v_insumos <> p_insumos or v_composicoes <> p_composicoes then
    raise exception 'A carga ficou incompleta: esperava % insumos e % composições, chegaram % e %.', p_insumos, p_composicoes, v_insumos, v_composicoes;
  end if;
  update public.sinapi_referencia set atual = false where atual and mes <> p_mes;
  update public.sinapi_referencia set atual = true, situacao = 'pronta', insumos = p_insumos, composicoes = p_composicoes where mes = p_mes;
end;
$$;

revoke all on function public.sinapi_publicar(text, integer, integer) from public;
grant execute on function public.sinapi_publicar(text, integer, integer) to authenticated;
