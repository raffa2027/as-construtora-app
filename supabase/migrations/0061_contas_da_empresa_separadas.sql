-- Contas bancárias da empresa em um lugar separado, lido só por quem tem a permissão "Contas bancárias da empresa".
-- Esta parte SÓ COPIA: nada é apagado do cadastro da empresa. Pode rodar mais de uma vez.

create table if not exists public.empresas_contas (
  cliente_id text not null default public.cliente_atual() references public.clientes (id),
  id text not null,
  dados jsonb not null,
  atualizado_em timestamptz not null default now(),
  primary key (cliente_id, id)
);

alter table public.empresas_contas enable row level security;

drop trigger if exists carimbar on public.empresas_contas;
create trigger carimbar before insert or update on public.empresas_contas for each row execute function public.carimbar();
drop trigger if exists fixar_cliente on public.empresas_contas;
create trigger fixar_cliente before insert or update on public.empresas_contas for each row execute function public.fixar_cliente();

drop policy if exists so_do_cliente on public.empresas_contas;
create policy so_do_cliente on public.empresas_contas as restrictive for all to authenticated
  using (cliente_id = (select public.cliente_atual())) with check (cliente_id = (select public.cliente_atual()));
drop policy if exists empresas_contas_ler on public.empresas_contas;
create policy empresas_contas_ler on public.empresas_contas for select to authenticated using ((select public.perfil_permite('contas_empresa', 'ver')));

-- O app não grava aqui direto: quem grava é o gatilho abaixo, a partir do cadastro da empresa (só o administrador).
revoke all on public.empresas_contas from anon, authenticated;
grant select on public.empresas_contas to authenticated;
grant select, insert, update, delete on public.empresas_contas to service_role;

create or replace function public.copiar_contas_da_empresa() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.empresas_contas where cliente_id = old.cliente_id and id = old.id;
    return old;
  end if;
  if new.dados ? 'contas' then
    insert into public.empresas_contas (cliente_id, id, dados)
    values (new.cliente_id, new.id, jsonb_build_object('id', new.id, 'contas', new.dados -> 'contas'))
    on conflict (cliente_id, id) do update set dados = excluded.dados;
  end if;
  return new;
end
$$;

drop trigger if exists copiar_contas on public.empresas;
create trigger copiar_contas after insert or update or delete on public.empresas
  for each row execute function public.copiar_contas_da_empresa();

insert into public.empresas_contas (cliente_id, id, dados)
select e.cliente_id, e.id, jsonb_build_object('id', e.id, 'contas', e.dados -> 'contas')
from public.empresas e where e.dados ? 'contas'
on conflict (cliente_id, id) do update set dados = excluded.dados;

-- Administrador e financeiro já começam com a permissão.
update public.perfis
set dados = jsonb_set(dados, '{permissoes,contas_empresa}', '{"ver": true}', true)
where dados ->> 'codigo' in ('admin', 'financeiro') and dados ? 'permissoes';

-- Conferência: os dois números de cada linha têm de ser iguais.
select
  (select count(*) from public.empresas where dados ? 'contas') as empresas,
  (select count(*) from public.empresas_contas) as copiadas,
  (select coalesce(sum(jsonb_array_length(dados -> 'contas')), 0) from public.empresas where dados ? 'contas') as contas,
  (select coalesce(sum(jsonb_array_length(dados -> 'contas')), 0) from public.empresas_contas) as contas_copiadas;
