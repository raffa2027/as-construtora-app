-- Etapa 1 da A&S Obras.
-- Os cadastros desta etapa nascem no aparelho. Este esquema é a base remota
-- da Etapa 2. As tabelas ficam com RLS ligado e sem política: o cliente anon
-- não lê nem grava esses dados.
-- A exceção é o bucket as-obras, só para a logo (decisão 23) e a foto de perfil.
-- A chave anon do app alcança apenas esses caminhos. Trocar isso por políticas
-- por usuário autenticado é trabalho da sincronização da Etapa 2.

create table if not exists perfis (
  id text primary key,
  nome text not null,
  codigo text,
  sistema boolean not null default false,
  acesso_total boolean not null default false,
  permissoes jsonb not null
);

create table if not exists usuarios (
  id text primary key,
  nome text not null,
  email text not null unique,
  perfil_id text not null references perfis (id),
  ativo boolean not null default true,
  administrador_geral boolean not null default false,
  obra_ids text[] not null default '{}',
  fornecedor_id text
);

create table if not exists obras (
  id text primary key,
  nome text not null,
  endereco text not null default '',
  cidade text not null default '',
  uf text not null default '',
  status text not null,
  inicio date,
  previsao_termino date,
  data_real_termino date,
  data_finalizacao_empreendimento date,
  data_inicio_vendas date,
  area_total numeric,
  capital_investido numeric,
  engenheiro_id text,
  observacoes text not null default '',
  data_pesos_definidos date
);

create table if not exists unidades (
  id text primary key,
  obra_id text not null references obras (id),
  numero text not null,
  andar_ou_bloco text not null default '',
  tipologia text not null default '',
  area numeric,
  valor_pedido numeric,
  data_disponibilidade date,
  campos_personalizados jsonb not null default '[]'
);

create table if not exists pessoas (
  id text primary key,
  papel text not null,
  tipo_pessoa text not null,
  nome text not null default '',
  cpf text not null default '',
  razao_social text not null default '',
  nome_fantasia text not null default '',
  cnpj text not null default '',
  inscricao text not null default '',
  contato text not null default '',
  pix text not null default '',
  banco text not null default '',
  agencia text not null default '',
  conta text not null default '',
  servicos_ou_materiais text not null default '',
  emite_nf boolean not null default false,
  usuario_id text
);

create table if not exists tipos_documento (
  id text primary key,
  ambito text not null,
  nome text not null,
  tem_validade boolean not null default false,
  antecedencia_dias integer,
  ativo boolean not null default true
);

create table if not exists documentos (
  id text primary key,
  ambito text not null,
  obra_id text,
  tipo_documento_id text not null references tipos_documento (id),
  titulo text not null,
  validade date
);

create table if not exists revisoes_documento (
  id text primary key,
  documento_id text not null references documentos (id) on delete cascade,
  numero integer not null,
  nome_arquivo text not null,
  mime text not null default '',
  criada_em timestamptz not null,
  autor_id text not null,
  autor_nome text not null,
  vigente boolean not null default false
);

create table if not exists revogacoes_documento (
  id text primary key,
  alvo_tipo text not null,
  alvo_id text not null,
  escopo text not null,
  obra_id text,
  tipo_documento_id text,
  pode_ver boolean not null,
  pode_incluir boolean not null
);

create table if not exists overrides_permissao (
  id text primary key,
  usuario_id text not null references usuarios (id) on delete cascade,
  modulo text not null,
  acao text not null,
  efeito text not null
);

alter table perfis enable row level security;
alter table usuarios enable row level security;
alter table obras enable row level security;
alter table unidades enable row level security;
alter table pessoas enable row level security;
alter table tipos_documento enable row level security;
alter table documentos enable row level security;
alter table revisoes_documento enable row level security;
alter table revogacoes_documento enable row level security;
alter table overrides_permissao enable row level security;

insert into storage.buckets (id, name, public)
values ('as-obras', 'as-obras', false)
on conflict (id) do nothing;

-- Caminhos: empresa/logo-horizontal, empresa/logo-quadrada, usuarios/<id>/foto
create policy "as_obras_imagens_select"
  on storage.objects for select
  to anon, authenticated
  using (
    bucket_id = 'as-obras'
    and (
      name in ('empresa/logo-horizontal', 'empresa/logo-quadrada')
      or name like 'usuarios/%/foto'
    )
  );

create policy "as_obras_imagens_insert"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'as-obras'
    and (
      name in ('empresa/logo-horizontal', 'empresa/logo-quadrada')
      or name like 'usuarios/%/foto'
    )
  );

create policy "as_obras_imagens_update"
  on storage.objects for update
  to anon, authenticated
  using (
    bucket_id = 'as-obras'
    and (
      name in ('empresa/logo-horizontal', 'empresa/logo-quadrada')
      or name like 'usuarios/%/foto'
    )
  )
  with check (
    bucket_id = 'as-obras'
    and (
      name in ('empresa/logo-horizontal', 'empresa/logo-quadrada')
      or name like 'usuarios/%/foto'
    )
  );

create policy "as_obras_imagens_delete"
  on storage.objects for delete
  to anon, authenticated
  using (
    bucket_id = 'as-obras'
    and (
      name in ('empresa/logo-horizontal', 'empresa/logo-quadrada')
      or name like 'usuarios/%/foto'
    )
  );
