-- Corrigir recebimento: o engenheiro que registrou a entrega pode corrigi-la no mesmo dia (fuso de São Paulo).
-- O administrador (ou quem tem "Aprovar" em Pedidos) corrige sempre. Os demais só acrescentam anexos.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create or replace function public.recebimentos_conferir() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.perfil_permite('pedidos', 'aprovar') then
    return new;
  end if;
  -- Quem registrou a entrega corrige no mesmo dia; fora isso, só o que não mexe nos dados da entrega.
  if not (old.dados ->> 'criadoPorId' = public.eu()
     and ((old.dados ->> 'criadoEm')::timestamptz at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date
     and new.dados ->> 'tipo' = 'entrega' and new.dados -> 'numeroPedido' = old.dados -> 'numeroPedido') then
    if new.dados -> 'itens' is distinct from old.dados -> 'itens'
       or new.dados -> 'documento' is distinct from old.dados -> 'documento'
       or new.dados -> 'numeroDocumento' is distinct from old.dados -> 'numeroDocumento'
       or new.dados -> 'data' is distinct from old.dados -> 'data'
       or new.dados -> 'tipo' is distinct from old.dados -> 'tipo'
       or new.dados -> 'numeroPedido' is distinct from old.dados -> 'numeroPedido'
       or new.dados -> 'observacao' is distinct from old.dados -> 'observacao' then
      raise exception 'Só o administrador altera um recebimento depois do dia em que foi registrado. Você pode acrescentar anexos.';
    end if;
  end if;
  if jsonb_array_length(coalesce(new.dados -> 'anexos', '[]'::jsonb)) < jsonb_array_length(coalesce(old.dados -> 'anexos', '[]'::jsonb)) then
    raise exception 'Só o administrador remove um anexo.';
  end if;
  return new;
end;
$$;
