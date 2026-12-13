-- Despesa paga pelo engenheiro (conta pequena da obra, paga do bolso) e limite mensal por obra.
-- O engenheiro só lança despesa "a pagar" ou "paga por ele" (sempre em nome dele, com o arquivo da nota ou do recibo). A despesa paga pela
-- empresa é lançada só pelo administrador. O engenheiro não passa do limite mensal da obra (campo limiteMensalEngenheiro da obra; sem valor, zero).
-- O que o administrador lança em nome do engenheiro não conta no limite. Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create or replace function public.despesas_conferir() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  limite numeric;
  usado numeric;
begin
  if auth.uid() is null or public.perfil_permite('pedidos', 'aprovar') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.obra_id is null then
      raise exception 'As despesas da empresa são só do administrador.';
    end if;
    if new.dados ->> 'criadoPorId' is distinct from public.eu() then
      raise exception 'A despesa tem de ser lançada em nome de quem a está lançando.';
    end if;
    if new.dados ->> 'situacao' = 'a_pagar' then
      if jsonb_array_length(coalesce(new.dados -> 'anexos', '[]'::jsonb)) = 0 and coalesce(new.dados ->> 'parcelaNumero', '1') = '1' then
        raise exception 'Anexe a foto ou o PDF da conta.';
      end if;
    else
      if new.dados -> 'pagoPorEngenheiro' ->> 'id' is distinct from public.eu() then
        raise exception 'Escolha "A pagar" ou "Paga pelo engenheiro". A despesa paga pela empresa é lançada pelo administrador.';
      end if;
      if jsonb_array_length(coalesce(new.dados -> 'anexos', '[]'::jsonb)) = 0 then
        raise exception 'Anexe a foto ou o PDF da nota ou do recibo.';
      end if;
      if new.dados -> 'reembolso' ->> 'situacao' is distinct from 'a_reembolsar' then
        raise exception 'A despesa paga pelo engenheiro nasce a reembolsar.';
      end if;
      select coalesce((o.dados ->> 'limiteMensalEngenheiro')::numeric, 0) into limite from public.obras o where o.id = new.obra_id;
      select coalesce(sum((d.dados ->> 'valor')::numeric), 0) into usado from public.despesas d
        where d.obra_id = new.obra_id and d.id <> new.id
          and d.dados -> 'pagoPorEngenheiro' ->> 'id' = public.eu() and d.dados ->> 'criadoPorId' = public.eu()
          and substr(d.dados ->> 'data', 1, 7) = substr(new.dados ->> 'data', 1, 7);
      if usado + (new.dados ->> 'valor')::numeric > coalesce(limite, 0) + 0.004 then
        raise exception 'Passa do limite do mês para pagamentos feitos pelo engenheiro. Fale com o administrador.';
      end if;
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
