-- Atendimentos de pós-obra (reparos e retrabalhos depois da obra concluída), com fotos, como o diário de obra.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.atendimentos_pos_obra (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);
alter table public.atendimentos_pos_obra enable row level security;
drop trigger if exists carimbar on public.atendimentos_pos_obra;
create trigger carimbar before insert or update on public.atendimentos_pos_obra for each row execute function public.carimbar();
drop policy if exists pos_obra_ler on public.atendimentos_pos_obra;
drop policy if exists pos_obra_criar on public.atendimentos_pos_obra;
drop policy if exists pos_obra_alterar on public.atendimentos_pos_obra;
drop policy if exists pos_obra_apagar on public.atendimentos_pos_obra;
create policy pos_obra_ler on public.atendimentos_pos_obra for select to authenticated using (public.perfil_permite('diario', 'ver') and public.atua_na_obra(obra_id));
create policy pos_obra_criar on public.atendimentos_pos_obra for insert to authenticated with check (public.perfil_permite('diario', 'lancar') and public.atua_na_obra(obra_id));
create policy pos_obra_alterar on public.atendimentos_pos_obra for update to authenticated using (public.perfil_permite('diario', 'lancar') and public.atua_na_obra(obra_id)) with check (public.perfil_permite('diario', 'lancar') and public.atua_na_obra(obra_id));
create policy pos_obra_apagar on public.atendimentos_pos_obra for delete to authenticated using (public.sou_admin());
grant select, insert, update, delete on public.atendimentos_pos_obra to authenticated;
grant select, insert, update, delete on public.atendimentos_pos_obra to service_role;
