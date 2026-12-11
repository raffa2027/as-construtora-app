-- Anexos (foto ou PDF) do documento de cada recebimento.
-- Quem lança pedidos pode ACRESCENTAR anexos a uma entrega já registrada; só quem aprova (administrador) altera outra coisa,
-- remove anexo ou exclui a entrega. Os arquivos vão para o bucket as-obras, em obras/<obra>/recebimentos/..., que as regras
-- de armazenamento já cobrem (quem atua na obra envia; só o administrador apaga).
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

drop policy if exists recebimentos_alterar on public.recebimentos_compra;
create policy recebimentos_alterar on public.recebimentos_compra for update to authenticated
  using (((select public.perfil_permite('pedidos', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id))
  with check (((select public.perfil_permite('pedidos', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id));

create or replace function public.recebimentos_conferir() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.perfil_permite('pedidos', 'aprovar') then
    return new;
  end if;
  if new.dados -> 'itens' is distinct from old.dados -> 'itens'
     or new.dados -> 'documento' is distinct from old.dados -> 'documento'
     or new.dados -> 'numeroDocumento' is distinct from old.dados -> 'numeroDocumento'
     or new.dados -> 'data' is distinct from old.dados -> 'data'
     or new.dados -> 'tipo' is distinct from old.dados -> 'tipo'
     or new.dados -> 'numeroPedido' is distinct from old.dados -> 'numeroPedido'
     or new.dados -> 'observacao' is distinct from old.dados -> 'observacao' then
    raise exception 'Só o administrador altera um recebimento já registrado. Você pode acrescentar anexos.';
  end if;
  if jsonb_array_length(coalesce(new.dados -> 'anexos', '[]'::jsonb)) < jsonb_array_length(coalesce(old.dados -> 'anexos', '[]'::jsonb)) then
    raise exception 'Só o administrador remove um anexo.';
  end if;
  return new;
end;
$$;

drop trigger if exists conferir on public.recebimentos_compra;
create trigger conferir before update on public.recebimentos_compra for each row execute function public.recebimentos_conferir();
