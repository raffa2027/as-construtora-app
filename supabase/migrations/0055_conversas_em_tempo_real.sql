-- Conversas em tempo real: o Supabase passa a avisar o app quando uma mensagem é gravada ou apagada.
-- As regras de leitura continuam valendo: cada pessoa só é avisada do que já pode ver. Pode repetir sem problema.

do $$
declare
  nome text;
begin
  foreach nome in array array['mensagens_conversa', 'mensagens_apagadas'] loop
    if not exists (select 1 from pg_publication_tables p where p.pubname = 'supabase_realtime' and p.schemaname = 'public' and p.tablename = nome) then
      execute format('alter publication supabase_realtime add table public.%I', nome);
    end if;
  end loop;
end $$;
