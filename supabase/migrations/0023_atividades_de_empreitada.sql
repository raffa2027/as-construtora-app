-- Banco de atividades de empreitada. Quem vê pedidos consulta; quem lança ou aprova cadastra uma atividade nova;
-- só quem aprova (administrador) corrige, inativa ou exclui. Os contratos ganham o vínculo com a atividade dentro do próprio dado.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.atividades_empreitada (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now()
);

alter table public.atividades_empreitada enable row level security;
drop trigger if exists carimbar on public.atividades_empreitada;
create trigger carimbar before insert or update on public.atividades_empreitada for each row execute function public.carimbar();

drop policy if exists atividades_emp_ler on public.atividades_empreitada;
drop policy if exists atividades_emp_criar on public.atividades_empreitada;
drop policy if exists atividades_emp_alterar on public.atividades_empreitada;
drop policy if exists atividades_emp_apagar on public.atividades_empreitada;
create policy atividades_emp_ler on public.atividades_empreitada for select to authenticated
  using ((select public.perfil_permite('pedidos', 'ver')));
create policy atividades_emp_criar on public.atividades_empreitada for insert to authenticated
  with check ((select public.perfil_permite('pedidos', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar')));
create policy atividades_emp_alterar on public.atividades_empreitada for update to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')))
  with check ((select public.perfil_permite('pedidos', 'aprovar')));
create policy atividades_emp_apagar on public.atividades_empreitada for delete to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')));

grant select, insert, update, delete on public.atividades_empreitada to authenticated;
grant select, insert, update, delete on public.atividades_empreitada to service_role;
