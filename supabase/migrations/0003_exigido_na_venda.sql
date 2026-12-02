-- Marcação do tipo. Na Etapa 1 não bloqueia a venda.
alter table tipos_documento
  add column if not exists exigido_na_venda boolean not null default false;
