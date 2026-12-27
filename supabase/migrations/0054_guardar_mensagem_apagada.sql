-- Corrige o apagar mensagem. Faltava a permissão para gravar o original, e a mensagem era apagada sem ele.
-- Agora o próprio servidor guarda o original na hora de apagar. Pode repetir sem problema.

grant select, insert, update on public.mensagens_apagadas to authenticated;

drop policy if exists msg_apagada_alterar on public.mensagens_apagadas;
create policy msg_apagada_alterar on public.mensagens_apagadas for update to authenticated
  using (public.sou_admin() or mensagens_apagadas.remetente_id = public.eu())
  with check (public.sou_admin() or mensagens_apagadas.remetente_id = public.eu());

create or replace function public.mensagens_guardar_original() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (old.dados -> 'apagada') is null and (new.dados -> 'apagada') is not null then
    insert into public.mensagens_apagadas (id, dados)
    values (old.id, jsonb_build_object(
      'id', old.id, 'obraId', old.dados -> 'obraId', 'remetenteId', old.dados -> 'remetenteId',
      'texto', coalesce(old.dados -> 'texto', '""'::jsonb), 'anexos', coalesce(old.dados -> 'anexos', '[]'::jsonb)))
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists guardar_original on public.mensagens_conversa;
create trigger guardar_original before update on public.mensagens_conversa
  for each row execute function public.mensagens_guardar_original();
