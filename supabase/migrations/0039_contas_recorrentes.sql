-- Contas recorrentes (contabilidade, aluguel): o administrador cadastra uma vez e o app cria a conta a pagar de cada mês.
-- Só o administrador geral lê, cria, altera e apaga. Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.contas_recorrentes (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
alter table public.contas_recorrentes enable row level security;
drop trigger if exists carimbar on public.contas_recorrentes;
create trigger carimbar before insert or update on public.contas_recorrentes for each row execute function public.carimbar();
drop policy if exists conta_rec_ler on public.contas_recorrentes;
drop policy if exists conta_rec_criar on public.contas_recorrentes;
drop policy if exists conta_rec_alterar on public.contas_recorrentes;
drop policy if exists conta_rec_apagar on public.contas_recorrentes;
create policy conta_rec_ler on public.contas_recorrentes for select to authenticated using (public.sou_admin());
create policy conta_rec_criar on public.contas_recorrentes for insert to authenticated with check (public.sou_admin());
create policy conta_rec_alterar on public.contas_recorrentes for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy conta_rec_apagar on public.contas_recorrentes for delete to authenticated using (public.sou_admin());
grant select, insert, update, delete on public.contas_recorrentes to authenticated;
grant select, insert, update, delete on public.contas_recorrentes to service_role;
