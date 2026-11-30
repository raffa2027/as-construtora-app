-- Versões opcionais da logo para fundo escuro.
-- Caminhos novos: empresa/logo-horizontal-escura e empresa/logo-quadrada-escura.

drop policy if exists "as_obras_imagens_select" on storage.objects;
drop policy if exists "as_obras_imagens_insert" on storage.objects;
drop policy if exists "as_obras_imagens_update" on storage.objects;
drop policy if exists "as_obras_imagens_delete" on storage.objects;

create policy "as_obras_imagens_select"
  on storage.objects for select
  to anon, authenticated
  using (
    bucket_id = 'as-obras'
    and (
      name in (
        'empresa/logo-horizontal',
        'empresa/logo-quadrada',
        'empresa/logo-horizontal-escura',
        'empresa/logo-quadrada-escura'
      )
      or name like 'usuarios/%/foto'
    )
  );

create policy "as_obras_imagens_insert"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'as-obras'
    and (
      name in (
        'empresa/logo-horizontal',
        'empresa/logo-quadrada',
        'empresa/logo-horizontal-escura',
        'empresa/logo-quadrada-escura'
      )
      or name like 'usuarios/%/foto'
    )
  );

create policy "as_obras_imagens_update"
  on storage.objects for update
  to anon, authenticated
  using (
    bucket_id = 'as-obras'
    and (
      name in (
        'empresa/logo-horizontal',
        'empresa/logo-quadrada',
        'empresa/logo-horizontal-escura',
        'empresa/logo-quadrada-escura'
      )
      or name like 'usuarios/%/foto'
    )
  )
  with check (
    bucket_id = 'as-obras'
    and (
      name in (
        'empresa/logo-horizontal',
        'empresa/logo-quadrada',
        'empresa/logo-horizontal-escura',
        'empresa/logo-quadrada-escura'
      )
      or name like 'usuarios/%/foto'
    )
  );

create policy "as_obras_imagens_delete"
  on storage.objects for delete
  to anon, authenticated
  using (
    bucket_id = 'as-obras'
    and (
      name in (
        'empresa/logo-horizontal',
        'empresa/logo-quadrada',
        'empresa/logo-horizontal-escura',
        'empresa/logo-quadrada-escura'
      )
      or name like 'usuarios/%/foto'
    )
  );
