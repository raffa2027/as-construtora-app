-- Correção de entrega pedida pelo administrador ao engenheiro.
-- Até aqui, só o administrador alterava uma entrega já registrada (itens, documento, data...). Agora o engenheiro também pode:
--   a) corrigir a entrega quando o administrador pediu a correção (dados -> correcaoPedida, ainda sem resposta "não há erro");
--   b) corrigir a própria entrega logo depois de registrar (o app só libera no mesmo dia; aqui a janela é de 36 horas).
-- O engenheiro não pode criar o pedido de correção nem marcar a diferença da nota como conferida: isso é do administrador.
-- Remover anexo continua só do administrador. Rode ANTES de usar o app atualizado. Pode repetir sem problema.

create or replace function public.recebimentos_conferir() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  correcao_aberta boolean := (old.dados -> 'correcaoPedida') is not null and (old.dados #> '{correcaoPedida,semErro}') is null;
  propria_recente boolean := old.dados ->> 'criadoPorId' = public.eu()
    and (old.dados ->> 'criadoEm')::timestamptz > now() - interval '36 hours';
begin
  if auth.uid() is null or public.perfil_permite('pedidos', 'aprovar') then
    return new;
  end if;
  if not (correcao_aberta or propria_recente)
     and (new.dados -> 'itens' is distinct from old.dados -> 'itens'
       or new.dados -> 'documento' is distinct from old.dados -> 'documento'
       or new.dados -> 'numeroDocumento' is distinct from old.dados -> 'numeroDocumento'
       or new.dados -> 'data' is distinct from old.dados -> 'data'
       or new.dados -> 'observacao' is distinct from old.dados -> 'observacao') then
    raise exception 'Só o administrador altera um recebimento já registrado. Você pode acrescentar anexos.';
  end if;
  if new.dados -> 'tipo' is distinct from old.dados -> 'tipo'
     or new.dados -> 'numeroPedido' is distinct from old.dados -> 'numeroPedido' then
    raise exception 'Só o administrador altera um recebimento já registrado. Você pode acrescentar anexos.';
  end if;
  if jsonb_array_length(coalesce(new.dados -> 'anexos', '[]'::jsonb)) < jsonb_array_length(coalesce(old.dados -> 'anexos', '[]'::jsonb)) then
    raise exception 'Só o administrador remove um anexo.';
  end if;
  -- O pedido de correção e a conferência da diferença são do administrador. O engenheiro só pode tirar (ao corrigir) ou responder "não há erro".
  if (new.dados -> 'correcaoPedida') is not null
     and (new.dados #- '{correcaoPedida,semErro}' -> 'correcaoPedida') is distinct from (old.dados #- '{correcaoPedida,semErro}' -> 'correcaoPedida') then
    raise exception 'Só o administrador pede a correção de uma entrega.';
  end if;
  if (new.dados -> 'diferencaConferida') is not null
     and (new.dados -> 'diferencaConferida') is distinct from (old.dados -> 'diferencaConferida') then
    raise exception 'Só o administrador confere a diferença da nota.';
  end if;
  return new;
end;
$$;

drop trigger if exists conferir on public.recebimentos_compra;
create trigger conferir before update on public.recebimentos_compra for each row execute function public.recebimentos_conferir();
