-- Parceiros: engenheiro e encarregado só o administrador (quem aprova em Parceiros) cadastra ou edita.
-- Os demais tipos, quem lança cadastra e edita. Cada edição feita por engenheiro gera um registro de alteração
-- que vira alerta para o administrador. Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

drop policy if exists pessoas_criar on public.pessoas;
drop policy if exists pessoas_alterar on public.pessoas;
create policy pessoas_criar on public.pessoas for insert to authenticated
  with check (
    (select public.perfil_permite('fornecedores', 'aprovar'))
    or ((select public.perfil_permite('fornecedores', 'lancar')) and not (dados -> 'papeis' ?| array['ENGENHEIRO', 'ENCARREGADO']))
  );
create policy pessoas_alterar on public.pessoas for update to authenticated
  using (
    (select public.perfil_permite('fornecedores', 'aprovar'))
    or ((select public.perfil_permite('fornecedores', 'lancar')) and not (dados -> 'papeis' ?| array['ENGENHEIRO', 'ENCARREGADO']))
  )
  with check (
    (select public.perfil_permite('fornecedores', 'aprovar'))
    or ((select public.perfil_permite('fornecedores', 'lancar')) and not (dados -> 'papeis' ?| array['ENGENHEIRO', 'ENCARREGADO']))
  );

create table if not exists public.alteracoes_parceiro (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now()
);

alter table public.alteracoes_parceiro enable row level security;
drop trigger if exists carimbar on public.alteracoes_parceiro;
create trigger carimbar before insert or update on public.alteracoes_parceiro for each row execute function public.carimbar();

drop policy if exists alteracoes_parceiro_ler on public.alteracoes_parceiro;
drop policy if exists alteracoes_parceiro_criar on public.alteracoes_parceiro;
drop policy if exists alteracoes_parceiro_alterar on public.alteracoes_parceiro;
drop policy if exists alteracoes_parceiro_apagar on public.alteracoes_parceiro;
create policy alteracoes_parceiro_ler on public.alteracoes_parceiro for select to authenticated
  using ((select public.perfil_permite('fornecedores', 'ver')));
create policy alteracoes_parceiro_criar on public.alteracoes_parceiro for insert to authenticated
  with check ((select public.perfil_permite('fornecedores', 'lancar')) or (select public.perfil_permite('fornecedores', 'aprovar')));
create policy alteracoes_parceiro_alterar on public.alteracoes_parceiro for update to authenticated
  using ((select public.perfil_permite('fornecedores', 'aprovar')))
  with check ((select public.perfil_permite('fornecedores', 'aprovar')));
create policy alteracoes_parceiro_apagar on public.alteracoes_parceiro for delete to authenticated
  using ((select public.perfil_permite('fornecedores', 'aprovar')));

grant select, insert, update, delete on public.alteracoes_parceiro to authenticated;
grant select, insert, update, delete on public.alteracoes_parceiro to service_role;
