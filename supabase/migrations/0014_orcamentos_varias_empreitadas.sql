-- Orçamento com várias empreitadas por orçamento (lista "empreitadas") e vários orçamentos por etapa (número do orçamento).
-- Troca a conferência do orçamento para olhar a lista de empreitadas. Rode depois da 0013. Pode repetir sem problema.

create or replace function public.orcamentos_conferir() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Sem login (painel ou servidor) ou com permissão de aprovar: sem restrição extra.
  if auth.uid() is null or public.perfil_permite('orcamento', 'aprovar') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.dados ->> 'situacao' not in ('em_elaboracao', 'devolvido') then
      raise exception 'Só dá para apagar um orçamento que ainda não foi enviado.';
    end if;
    return old;
  end if;
  if new.dados ->> 'situacao' in ('aprovado', 'devolvido', 'substituido')
     and (tg_op = 'INSERT' or old.dados ->> 'situacao' is distinct from new.dados ->> 'situacao') then
    raise exception 'Só quem aprova orçamentos pode aprovar ou devolver.';
  end if;
  if tg_op = 'UPDATE' and old.dados ->> 'situacao' in ('aguardando', 'aprovado', 'substituido')
     and (new.dados -> 'itens' is distinct from old.dados -> 'itens' or new.dados -> 'empreitadas' is distinct from old.dados -> 'empreitadas') then
    raise exception 'Este orçamento está travado. Retire o envio ou abra uma revisão para alterá-lo.';
  end if;
  return new;
end;
$$;
