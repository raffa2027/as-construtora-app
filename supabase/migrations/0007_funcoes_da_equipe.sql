-- Cadastro das funções da equipe (pedreiro, servente…) usado no diário de obra.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.funcoes_equipe (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());

alter table public.funcoes_equipe enable row level security;
drop trigger if exists carimbar on public.funcoes_equipe;
create trigger carimbar before insert or update on public.funcoes_equipe for each row execute function public.carimbar();

drop policy if exists funcoes_equipe_ler on public.funcoes_equipe;
drop policy if exists funcoes_equipe_criar on public.funcoes_equipe;
drop policy if exists funcoes_equipe_alterar on public.funcoes_equipe;
drop policy if exists funcoes_equipe_apagar on public.funcoes_equipe;
create policy funcoes_equipe_ler on public.funcoes_equipe for select to authenticated using (public.eu() is not null);
create policy funcoes_equipe_criar on public.funcoes_equipe for insert to authenticated with check (public.perfil_permite('equipes', 'lancar'));
create policy funcoes_equipe_alterar on public.funcoes_equipe for update to authenticated using (public.perfil_permite('equipes', 'lancar')) with check (public.perfil_permite('equipes', 'lancar'));
create policy funcoes_equipe_apagar on public.funcoes_equipe for delete to authenticated using (public.sou_admin());

grant select, insert, update, delete on public.funcoes_equipe to authenticated;
grant select, insert, update, delete on public.funcoes_equipe to service_role;
