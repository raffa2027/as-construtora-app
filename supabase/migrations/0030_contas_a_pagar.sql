-- Contas a pagar: despesas com situação "a_pagar" são só do administrador. Quem só lança pedidos (engenheiro) não vê essas linhas,
-- e não consegue criar nem alterar uma conta a pagar. Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create or replace function public.despesas_conferir() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.perfil_permite('pedidos', 'aprovar') then
    return new;
  end if;
  if new.dados ->> 'situacao' = 'a_pagar' then
    raise exception 'Contas a pagar são só do administrador.';
  end if;
  if tg_op = 'UPDATE' then
    if (new.dados - 'anexos' - 'atualizadoEm') is distinct from (old.dados - 'anexos' - 'atualizadoEm') then
      raise exception 'Só o administrador corrige uma despesa lançada. Você pode acrescentar anexos.';
    end if;
    if jsonb_array_length(coalesce(new.dados -> 'anexos', '[]'::jsonb)) < jsonb_array_length(coalesce(old.dados -> 'anexos', '[]'::jsonb)) then
      raise exception 'Só o administrador remove um anexo da despesa.';
    end if;
  end if;
  return new;
end $$;

drop policy if exists despesas_ler on public.despesas;
create policy despesas_ler on public.despesas for select to authenticated
  using (
    (select public.perfil_permite('pedidos', 'ver')) and public.atua_na_obra(obra_id)
    and (dados ->> 'situacao' is distinct from 'a_pagar' or (select public.perfil_permite('pedidos', 'aprovar')))
  );
