-- Contratos de empreitada de mão de obra. Quem vê pedidos consulta; quem lança ou aprova propõe; só quem aprova (administrador)
-- aprova, devolve, corrige um contrato aprovado, remove anexo ou exclui. Os pagamentos agora pertencem ao contrato
-- (os da primeira versão, sem contrato, ficam na tabela mas o app não os usa).
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.contratos_empreitada (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);

alter table public.contratos_empreitada enable row level security;
drop trigger if exists carimbar on public.contratos_empreitada;
create trigger carimbar before insert or update on public.contratos_empreitada for each row execute function public.carimbar();

drop policy if exists contratos_emp_ler on public.contratos_empreitada;
drop policy if exists contratos_emp_criar on public.contratos_empreitada;
drop policy if exists contratos_emp_alterar on public.contratos_empreitada;
drop policy if exists contratos_emp_apagar on public.contratos_empreitada;
create policy contratos_emp_ler on public.contratos_empreitada for select to authenticated
  using ((select public.perfil_permite('pedidos', 'ver')) and public.atua_na_obra(obra_id));
create policy contratos_emp_criar on public.contratos_empreitada for insert to authenticated
  with check (((select public.perfil_permite('pedidos', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id));
create policy contratos_emp_alterar on public.contratos_empreitada for update to authenticated
  using (((select public.perfil_permite('pedidos', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id))
  with check (((select public.perfil_permite('pedidos', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id));
create policy contratos_emp_apagar on public.contratos_empreitada for delete to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));

-- Quem só lança (engenheiro): propõe (fica aguardando), corrige enquanto não aprovado e acrescenta anexos. Não aprova nem mexe em contrato aprovado.
create or replace function public.contratos_empreitada_conferir() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.perfil_permite('pedidos', 'aprovar') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.dados ->> 'situacao' is distinct from 'aguardando' then
      raise exception 'Um contrato proposto pelo engenheiro fica aguardando a aprovação do administrador.';
    end if;
    return new;
  end if;
  if new.dados ->> 'situacao' = 'aprovado' and old.dados ->> 'situacao' is distinct from 'aprovado' then
    raise exception 'Só o administrador aprova um contrato de empreitada.';
  end if;
  if old.dados ->> 'situacao' = 'aprovado' then
    -- Contrato aprovado: só acrescentar anexos.
    if (new.dados - 'anexos' - 'atualizadoEm') is distinct from (old.dados - 'anexos' - 'atualizadoEm') then
      raise exception 'Contrato aprovado só pode ser corrigido pelo administrador. Você pode acrescentar anexos.';
    end if;
  elsif new.dados ->> 'situacao' not in ('aguardando', 'devolvido') or (new.dados ->> 'situacao' = 'devolvido' and old.dados ->> 'situacao' is distinct from 'devolvido') then
    raise exception 'Só o administrador devolve um contrato de empreitada.';
  end if;
  if jsonb_array_length(coalesce(new.dados -> 'anexos', '[]'::jsonb)) < jsonb_array_length(coalesce(old.dados -> 'anexos', '[]'::jsonb)) then
    raise exception 'Só o administrador remove um anexo do contrato.';
  end if;
  return new;
end;
$$;

drop trigger if exists contratos_empreitada_conferir on public.contratos_empreitada;
create trigger contratos_empreitada_conferir before insert or update on public.contratos_empreitada for each row execute function public.contratos_empreitada_conferir();

grant select, insert, update, delete on public.contratos_empreitada to authenticated;
grant select, insert, update, delete on public.contratos_empreitada to service_role;
