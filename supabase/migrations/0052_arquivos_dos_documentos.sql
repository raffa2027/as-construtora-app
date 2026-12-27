-- Corrige o anexo de arquivos nos documentos. Nas regras antigas, "dados" dentro da consulta apontava para o
-- documento, e não para a revisão: nenhuma revisão era aceita nem lida. Pode repetir sem problema.

drop policy if exists revisoes_documento_ler on public.revisoes_documento;
drop policy if exists revisoes_documento_criar on public.revisoes_documento;
drop policy if exists revisoes_documento_alterar on public.revisoes_documento;

create policy revisoes_documento_ler on public.revisoes_documento for select to authenticated
  using (exists (select 1 from public.documentos d where d.id = revisoes_documento.dados ->> 'documentoId'));

create policy revisoes_documento_criar on public.revisoes_documento for insert to authenticated
  with check (exists (select 1 from public.documentos d where d.id = revisoes_documento.dados ->> 'documentoId')
    and (public.perfil_permite('documentos_empresa', 'lancar') or public.perfil_permite('documentos_obra', 'lancar')));

-- Publicar uma revisão nova também altera a anterior (deixa de ser a vigente).
create policy revisoes_documento_alterar on public.revisoes_documento for update to authenticated
  using (exists (select 1 from public.documentos d where d.id = revisoes_documento.dados ->> 'documentoId')
    and (public.perfil_permite('documentos_empresa', 'lancar') or public.perfil_permite('documentos_empresa', 'excluir')
      or public.perfil_permite('documentos_obra', 'lancar') or public.perfil_permite('documentos_obra', 'excluir')))
  with check (exists (select 1 from public.documentos d where d.id = revisoes_documento.dados ->> 'documentoId'));
