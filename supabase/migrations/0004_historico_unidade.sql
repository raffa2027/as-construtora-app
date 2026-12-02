-- Cada correção do cadastro da unidade guarda autor, instante, campo e os dois valores.
create table if not exists alteracoes_unidade (
  id text primary key,
  unidade_id text not null references unidades (id),
  autor_id text not null,
  autor_nome text not null,
  quando timestamptz not null,
  campo text not null,
  antes text not null default '',
  depois text not null default ''
);

alter table alteracoes_unidade enable row level security;
