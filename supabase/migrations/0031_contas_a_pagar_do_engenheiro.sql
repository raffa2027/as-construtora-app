-- Contas a pagar da obra: quem lança despesas na obra (engenheiro) também lança a conta a pagar, sempre com o arquivo da conta.
-- Baixa, correção e exclusão continuam só do administrador. O engenheiro vê as contas a pagar da obra em que atua, todas ou só as que
-- ele lançou, conforme a opção que o administrador marca em cada obra (campo contasAPagarDoEngenheiro: 'todas' ou 'lancadas').
-- As contas da empresa continuam só do administrador. Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create or replace function public.obra_mostra_todas_as_contas(p_obra text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select o.dados ->> 'contasAPagarDoEngenheiro' from public.obras o where o.id = p_obra), 'todas') <> 'lancadas'
$$;
grant execute on function public.obra_mostra_todas_as_contas(text) to authenticated;

create or replace function public.despesas_conferir() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.perfil_permite('pedidos', 'aprovar') then
    return new;
  end if;
  if tg_op = 'INSERT' and new.dados ->> 'situacao' = 'a_pagar' then
    if new.obra_id is null then
      raise exception 'As contas a pagar da empresa são só do administrador.';
    end if;
    if jsonb_array_length(coalesce(new.dados -> 'anexos', '[]'::jsonb)) = 0 and coalesce(new.dados ->> 'parcelaNumero', '1') = '1' then
      raise exception 'Anexe a foto ou o PDF da conta.';
    end if;
    if new.dados ->> 'criadoPorId' is distinct from public.eu() then
      raise exception 'A conta tem de ser lançada em nome de quem a está lançando.';
    end if;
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
    and (
      dados ->> 'situacao' is distinct from 'a_pagar'
      or (select public.perfil_permite('pedidos', 'aprovar'))
      or public.obra_mostra_todas_as_contas(obra_id)
      or dados ->> 'criadoPorId' = (select public.eu())
    )
  );
