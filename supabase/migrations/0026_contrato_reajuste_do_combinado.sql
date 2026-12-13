-- Contrato de empreitada: reajuste do combinado de pagamento. Depois de aprovado, o engenheiro (quem só lança) também pode reajustar as
-- parcelas, até a empreitada ser concluída, além de anexar, mudar a data final, concluir e registrar avisos. Só o administrador mexe no
-- resto, reabre e reajusta depois de concluída. Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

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
    -- Contrato aprovado: anexos, prazo, conclusão e avisos. O resto é do administrador.
    if (new.dados - 'anexos' - 'atualizadoEm' - 'dataFim' - 'concluidaEm' - 'concluidaPorNome' - 'avisos' - 'parcelas')
       is distinct from (old.dados - 'anexos' - 'atualizadoEm' - 'dataFim' - 'concluidaEm' - 'concluidaPorNome' - 'avisos' - 'parcelas') then
      raise exception 'Contrato aprovado só pode ser corrigido pelo administrador. Você pode acrescentar anexos, mudar o prazo e concluir a empreitada.';
    end if;
    if old.dados ->> 'concluidaEm' is not null then
      if new.dados ->> 'concluidaEm' is distinct from old.dados ->> 'concluidaEm' then
        raise exception 'Só o administrador reabre uma empreitada concluída.';
      end if;
      if new.dados ->> 'dataFim' is distinct from old.dados ->> 'dataFim' then
        raise exception 'Empreitada concluída: só o administrador altera o prazo.';
      end if;
      if new.dados -> 'parcelas' is distinct from old.dados -> 'parcelas' then
        raise exception 'Empreitada concluída: só o administrador reajusta o combinado.';
      end if;
    end if;
    if jsonb_array_length(coalesce(new.dados -> 'avisos', '[]'::jsonb)) < jsonb_array_length(coalesce(old.dados -> 'avisos', '[]'::jsonb)) then
      raise exception 'Só o administrador apaga um aviso do contrato.';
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
