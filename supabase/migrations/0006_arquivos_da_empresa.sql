-- Permite que quem lança documentos da empresa envie os arquivos para empresa/documentos/.
-- Pode repetir sem problema.

drop policy if exists "as_obras_criar" on storage.objects;
drop policy if exists "as_obras_alterar" on storage.objects;

create policy "as_obras_criar" on storage.objects for insert to authenticated with check (
  bucket_id = 'as-obras' and public.eu() is not null and (
    (name like 'empresa/%' and public.perfil_permite('configuracao_empresa', 'lancar'))
    or (name like 'empresa/documentos/%' and public.perfil_permite('documentos_empresa', 'lancar'))
    or (name like 'usuarios/' || public.eu() || '/%')
    or (name like 'obras/%' and public.atua_na_obra((storage.foldername(name))[2]))
  )
);
create policy "as_obras_alterar" on storage.objects for update to authenticated using (
  bucket_id = 'as-obras' and public.eu() is not null and (
    (name like 'empresa/%' and public.perfil_permite('configuracao_empresa', 'lancar'))
    or (name like 'empresa/documentos/%' and public.perfil_permite('documentos_empresa', 'lancar'))
    or (name like 'usuarios/' || public.eu() || '/%')
    or (name like 'obras/%' and public.atua_na_obra((storage.foldername(name))[2]))
  )
);
