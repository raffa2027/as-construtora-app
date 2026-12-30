-- Apaga as contas bancárias do cadastro da empresa (lugar antigo). Elas ficam só em empresas_contas (0061).
-- Guarda uma cópia antes. Se o lugar novo não bater com o antigo, nada é apagado. Pode rodar mais de uma vez.
begin;

do $$
begin
  if to_regnamespace('copia_antes_das_contas') is null then
    create schema copia_antes_das_contas;
    revoke all on schema copia_antes_das_contas from public, anon, authenticated;
    create table copia_antes_das_contas.empresas as table public.empresas;
  end if;
  if exists (
    select 1 from public.empresas e
    left join public.empresas_contas c on c.cliente_id = e.cliente_id and c.id = e.id
    where e.dados ? 'contas' and (c.dados -> 'contas') is distinct from (e.dados -> 'contas')
  ) then
    raise exception 'As contas do lugar novo não batem com as antigas. Nada foi apagado.';
  end if;
end
$$;

-- Daqui em diante o que o app grava vai para o lugar novo e não fica no cadastro.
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
    new.dados := new.dados - 'contas';
  end if;
  return new;
end
$$;

-- O "z" faz o gatilho rodar depois do fixar_cliente, já com o dono certo.
drop trigger if exists copiar_contas on public.empresas;
drop trigger if exists z_copiar_contas on public.empresas;
create trigger z_copiar_contas before insert or update or delete on public.empresas
  for each row execute function public.copiar_contas_da_empresa();

update public.empresas set dados = dados where dados ? 'contas';

commit;

select
  (select count(*) from public.empresas where dados ? 'contas') as ainda_no_lugar_antigo,
  (select coalesce(sum(jsonb_array_length(dados -> 'contas')), 0) from public.empresas_contas) as contas_no_lugar_novo,
  (select coalesce(sum(jsonb_array_length(dados -> 'contas')), 0) from copia_antes_das_contas.empresas where dados ? 'contas') as contas_na_copia;
