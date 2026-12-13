-- Equipe técnica (engenheiro e encarregado): contratos de prestação de serviço, com os pagamentos e as gratificações dentro de cada contrato.
-- Só o administrador lê, cria, altera e exclui: o engenheiro nem recebe estes dados. Os arquivos ficam em empresa/servico/, que também só o
-- administrador lê e grava. Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.contratos_servico (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);

alter table public.contratos_servico enable row level security;
drop trigger if exists carimbar on public.contratos_servico;
create trigger carimbar before insert or update on public.contratos_servico for each row execute function public.carimbar();

drop policy if exists contratos_servico_ler on public.contratos_servico;
drop policy if exists contratos_servico_criar on public.contratos_servico;
drop policy if exists contratos_servico_alterar on public.contratos_servico;
drop policy if exists contratos_servico_apagar on public.contratos_servico;
create policy contratos_servico_ler on public.contratos_servico for select to authenticated using (public.sou_admin());
create policy contratos_servico_criar on public.contratos_servico for insert to authenticated with check (public.sou_admin());
create policy contratos_servico_alterar on public.contratos_servico for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy contratos_servico_apagar on public.contratos_servico for delete to authenticated using (public.sou_admin());

grant select, insert, update, delete on public.contratos_servico to authenticated;
grant select, insert, update, delete on public.contratos_servico to service_role;

-- Arquivos: empresa/despesas/ e empresa/servico/ só o administrador lê e grava; o resto da pasta empresa/ continua como era.
drop policy if exists "as_obras_ler" on storage.objects;
drop policy if exists "as_obras_criar" on storage.objects;
drop policy if exists "as_obras_alterar" on storage.objects;

create policy "as_obras_ler" on storage.objects for select to authenticated using (
  bucket_id = 'as-obras' and public.eu() is not null and (
    (name like 'empresa/%' and ((name not like 'empresa/despesas/%' and name not like 'empresa/servico/%') or public.sou_admin()))
    or name like 'usuarios/%'
    or (name like 'obras/%' and public.atua_na_obra((storage.foldername(name))[2]))
  )
);
create policy "as_obras_criar" on storage.objects for insert to authenticated with check (
  bucket_id = 'as-obras' and public.eu() is not null and (
    (name like 'empresa/%' and name not like 'empresa/despesas/%' and name not like 'empresa/servico/%' and public.perfil_permite('configuracao_empresa', 'lancar'))
    or (name like 'empresa/documentos/%' and public.perfil_permite('documentos_empresa', 'lancar'))
    or ((name like 'empresa/despesas/%' or name like 'empresa/servico/%') and public.sou_admin())
    or (name like 'usuarios/' || public.eu() || '/%')
    or (name like 'obras/%' and public.atua_na_obra((storage.foldername(name))[2]))
  )
);
create policy "as_obras_alterar" on storage.objects for update to authenticated using (
  bucket_id = 'as-obras' and public.eu() is not null and (
    (name like 'empresa/%' and name not like 'empresa/despesas/%' and name not like 'empresa/servico/%' and public.perfil_permite('configuracao_empresa', 'lancar'))
    or (name like 'empresa/documentos/%' and public.perfil_permite('documentos_empresa', 'lancar'))
    or ((name like 'empresa/despesas/%' or name like 'empresa/servico/%') and public.sou_admin())
    or (name like 'usuarios/' || public.eu() || '/%')
    or (name like 'obras/%' and public.atua_na_obra((storage.foldername(name))[2]))
  )
);
