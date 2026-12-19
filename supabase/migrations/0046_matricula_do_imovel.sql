-- Matrícula do imóvel (número, cartório e cópia anexada) de cada unidade, usada no contrato de confissão de dívida.
-- Quem tem "vendas > ver" consulta nas obras em que atua; só o administrador geral cria, altera e apaga.
-- Os arquivos ficam em obras/<obra>/matriculas, que já seguem a regra das pastas das obras.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.matriculas_unidade (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);
alter table public.matriculas_unidade enable row level security;
drop trigger if exists carimbar on public.matriculas_unidade;
create trigger carimbar before insert or update on public.matriculas_unidade for each row execute function public.carimbar();

drop policy if exists matriculas_ler on public.matriculas_unidade;
drop policy if exists matriculas_criar on public.matriculas_unidade;
drop policy if exists matriculas_alterar on public.matriculas_unidade;
drop policy if exists matriculas_apagar on public.matriculas_unidade;
create policy matriculas_ler on public.matriculas_unidade for select to authenticated
  using ((select public.perfil_permite('vendas', 'ver')) and public.atua_na_obra(obra_id));
create policy matriculas_criar on public.matriculas_unidade for insert to authenticated with check (public.sou_admin());
create policy matriculas_alterar on public.matriculas_unidade for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy matriculas_apagar on public.matriculas_unidade for delete to authenticated using (public.sou_admin());

grant select, insert, update, delete on public.matriculas_unidade to authenticated;
grant select, insert, update, delete on public.matriculas_unidade to service_role;
