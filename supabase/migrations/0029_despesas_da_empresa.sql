-- Despesas da empresa (sem obra): só o administrador vê, lança, corrige e exclui. Os arquivos delas ficam em empresa/despesas/ e
-- também só o administrador lê. Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

drop policy if exists despesas_empresa_ler on public.despesas;
drop policy if exists despesas_empresa_criar on public.despesas;
drop policy if exists despesas_empresa_alterar on public.despesas;
drop policy if exists despesas_empresa_apagar on public.despesas;
create policy despesas_empresa_ler on public.despesas for select to authenticated using (obra_id is null and public.sou_admin());
create policy despesas_empresa_criar on public.despesas for insert to authenticated with check (obra_id is null and public.sou_admin());
create policy despesas_empresa_alterar on public.despesas for update to authenticated using (obra_id is null and public.sou_admin()) with check (obra_id is null and public.sou_admin());
create policy despesas_empresa_apagar on public.despesas for delete to authenticated using (obra_id is null and public.sou_admin());

-- Arquivos: empresa/despesas/ só o administrador lê e grava; o resto da pasta empresa/ continua como era.
drop policy if exists "as_obras_ler" on storage.objects;
drop policy if exists "as_obras_criar" on storage.objects;
drop policy if exists "as_obras_alterar" on storage.objects;

create policy "as_obras_ler" on storage.objects for select to authenticated using (
  bucket_id = 'as-obras' and public.eu() is not null and (
    (name like 'empresa/%' and (name not like 'empresa/despesas/%' or public.sou_admin()))
    or name like 'usuarios/%'
    or (name like 'obras/%' and public.atua_na_obra((storage.foldername(name))[2]))
  )
);
create policy "as_obras_criar" on storage.objects for insert to authenticated with check (
  bucket_id = 'as-obras' and public.eu() is not null and (
    (name like 'empresa/%' and name not like 'empresa/despesas/%' and public.perfil_permite('configuracao_empresa', 'lancar'))
    or (name like 'empresa/documentos/%' and public.perfil_permite('documentos_empresa', 'lancar'))
    or (name like 'empresa/despesas/%' and public.sou_admin())
    or (name like 'usuarios/' || public.eu() || '/%')
    or (name like 'obras/%' and public.atua_na_obra((storage.foldername(name))[2]))
  )
);
create policy "as_obras_alterar" on storage.objects for update to authenticated using (
  bucket_id = 'as-obras' and public.eu() is not null and (
    (name like 'empresa/%' and name not like 'empresa/despesas/%' and public.perfil_permite('configuracao_empresa', 'lancar'))
    or (name like 'empresa/documentos/%' and public.perfil_permite('documentos_empresa', 'lancar'))
    or (name like 'empresa/despesas/%' and public.sou_admin())
    or (name like 'usuarios/' || public.eu() || '/%')
    or (name like 'obras/%' and public.atua_na_obra((storage.foldername(name))[2]))
  )
);
