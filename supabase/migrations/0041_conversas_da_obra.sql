-- Conversas da obra: o grupo da obra (quem atua nela) e conversas diretas entre duas pessoas da obra.
-- Mensagem apagada perde o texto e os anexos; o original fica em mensagens_apagadas, que só o administrador (e quem escreveu) lê.
-- O administrador lê só as conversas de que participa. Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.mensagens_conversa (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored,
  tipo text generated always as (dados ->> 'tipo') stored,
  participantes jsonb generated always as (coalesce(dados -> 'participantes', '[]'::jsonb)) stored
);
alter table public.mensagens_conversa enable row level security;
drop trigger if exists carimbar on public.mensagens_conversa;
create trigger carimbar before insert or update on public.mensagens_conversa for each row execute function public.carimbar();
drop policy if exists msg_ler on public.mensagens_conversa;
drop policy if exists msg_criar on public.mensagens_conversa;
drop policy if exists msg_alterar on public.mensagens_conversa;
create policy msg_ler on public.mensagens_conversa for select to authenticated
  using (public.atua_na_obra(obra_id) and (tipo = 'grupo' or participantes @> to_jsonb(public.eu())));
create policy msg_criar on public.mensagens_conversa for insert to authenticated
  with check (public.atua_na_obra(obra_id) and dados ->> 'remetenteId' = public.eu() and (tipo = 'grupo' or participantes @> to_jsonb(public.eu())));
create policy msg_alterar on public.mensagens_conversa for update to authenticated
  using (public.atua_na_obra(obra_id) and (dados ->> 'remetenteId' = public.eu() or public.sou_admin()) and (tipo = 'grupo' or participantes @> to_jsonb(public.eu())))
  with check (public.atua_na_obra(obra_id) and (dados ->> 'remetenteId' = public.eu() or public.sou_admin()) and (tipo = 'grupo' or participantes @> to_jsonb(public.eu())));
-- Sem política de apagar: ninguém apaga a linha. Só dá para marcá-la como apagada.

-- A única alteração permitida é apagar: marcar "apagada" e esvaziar texto e anexos. O resto da mensagem não muda.
create or replace function public.mensagens_conferir() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if (old.dados -> 'apagada') is not null then
    raise exception 'Esta mensagem já foi apagada.';
  end if;
  if (new.dados - 'apagada' - 'texto' - 'anexos') is distinct from (old.dados - 'apagada' - 'texto' - 'anexos')
     or (new.dados -> 'apagada') is null
     or coalesce(new.dados ->> 'texto', '') <> ''
     or jsonb_array_length(coalesce(new.dados -> 'anexos', '[]'::jsonb)) <> 0 then
    raise exception 'Uma mensagem só pode ser apagada, não alterada.';
  end if;
  return new;
end;
$$;
drop trigger if exists conferir on public.mensagens_conversa;
create trigger conferir before update on public.mensagens_conversa for each row execute function public.mensagens_conferir();
grant select, insert, update on public.mensagens_conversa to authenticated;
grant select, insert, update, delete on public.mensagens_conversa to service_role;

create table if not exists public.mensagens_apagadas (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored,
  remetente_id text generated always as (dados ->> 'remetenteId') stored
);
alter table public.mensagens_apagadas enable row level security;
drop trigger if exists carimbar on public.mensagens_apagadas;
create trigger carimbar before insert or update on public.mensagens_apagadas for each row execute function public.carimbar();
drop policy if exists msg_apagada_ler on public.mensagens_apagadas;
drop policy if exists msg_apagada_criar on public.mensagens_apagadas;
create policy msg_apagada_ler on public.mensagens_apagadas for select to authenticated using (public.sou_admin() or remetente_id = public.eu());
create policy msg_apagada_criar on public.mensagens_apagadas for insert to authenticated
  with check (public.atua_na_obra(obra_id) and (public.sou_admin() or remetente_id = public.eu()));
grant select, insert on public.mensagens_apagadas to authenticated;
grant select, insert, update, delete on public.mensagens_apagadas to service_role;

create table if not exists public.leituras_conversa (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  usuario_id text generated always as (dados ->> 'usuarioId') stored
);
alter table public.leituras_conversa enable row level security;
drop trigger if exists carimbar on public.leituras_conversa;
create trigger carimbar before insert or update on public.leituras_conversa for each row execute function public.carimbar();
drop policy if exists leitura_ler on public.leituras_conversa;
drop policy if exists leitura_criar on public.leituras_conversa;
drop policy if exists leitura_alterar on public.leituras_conversa;
create policy leitura_ler on public.leituras_conversa for select to authenticated using (usuario_id = public.eu());
create policy leitura_criar on public.leituras_conversa for insert to authenticated with check (usuario_id = public.eu());
create policy leitura_alterar on public.leituras_conversa for update to authenticated using (usuario_id = public.eu()) with check (usuario_id = public.eu());
grant select, insert, update on public.leituras_conversa to authenticated;
grant select, insert, update, delete on public.leituras_conversa to service_role;
