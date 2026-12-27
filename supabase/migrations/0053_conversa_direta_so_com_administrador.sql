-- Conversa direta só com o administrador: quem não é administrador fala com ele ou no grupo da obra.
-- Pode repetir sem problema.

drop policy if exists msg_criar on public.mensagens_conversa;
create policy msg_criar on public.mensagens_conversa for insert to authenticated
  with check (
    public.atua_na_obra(mensagens_conversa.obra_id)
    and mensagens_conversa.dados ->> 'remetenteId' = public.eu()
    and (
      mensagens_conversa.tipo = 'grupo'
      or (
        mensagens_conversa.participantes @> to_jsonb(public.eu())
        and exists (
          select 1 from public.usuarios_app u
          where u.dados ->> 'administradorGeral' = 'true' and mensagens_conversa.participantes @> to_jsonb(u.id)
        )
      )
    )
  );
