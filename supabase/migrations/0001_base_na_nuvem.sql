-- A&S Obras: dados na nuvem, com acesso por usuário.
--
-- Como executar: Supabase > SQL Editor > New query > cole tudo > Run.
-- Pode ser executado de novo sem estragar nada (não apaga dados).
--
-- Cada cadastro é uma tabela com `id` e `dados` (jsonb). O app grava o mesmo objeto
-- que usa no aparelho; o servidor decide quem pode ler e gravar.
-- Nenhuma tabela é aberta ao público: sem login, nada é lido nem gravado.

-- ---------------------------------------------------------------- tabelas

create table if not exists public.usuarios_app (
  id text primary key,
  auth_id uuid not null unique references auth.users (id) on delete cascade,
  dados jsonb not null,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.perfis (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
create table if not exists public.overrides_permissao (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
create table if not exists public.pessoas (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
create table if not exists public.tipos_documento (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
create table if not exists public.revogacoes_documento (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
create table if not exists public.configuracao (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
create table if not exists public.horas_avisos (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());

-- Tabelas de uma obra: `obra_id` vem de dentro de `dados`, para o cliente não poder mentir sobre ele.
create table if not exists public.obras (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (id) stored
);
create table if not exists public.unidades (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);
create table if not exists public.etapas (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);
create table if not exists public.avancos (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);
create table if not exists public.diarios (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);
create table if not exists public.documentos (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);
create table if not exists public.revisoes_documento (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------- funções de acesso
-- Rodam com os direitos do dono para consultar as tabelas sem entrar em laço com as regras.

create or replace function public.eu() returns text
language sql stable security definer set search_path = '' as $$
  select u.id from public.usuarios_app u
  where u.auth_id = auth.uid()
    and (u.dados ->> 'administradorGeral' = 'true'
         or (u.dados ->> 'ativo' = 'true' and coalesce(u.dados ->> 'bloqueado', 'false') <> 'true'))
  limit 1
$$;

create or replace function public.sou_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.usuarios_app u
    where u.auth_id = auth.uid() and u.dados ->> 'administradorGeral' = 'true'
  )
$$;

create or replace function public.perfil_codigo() returns text
language sql stable security definer set search_path = '' as $$
  select p.dados ->> 'codigo'
  from public.usuarios_app u join public.perfis p on p.id = u.dados ->> 'perfilId'
  where u.id = public.eu()
$$;

-- Permissão do perfil, com as exceções individuais: revogar vence conceder.
create or replace function public.perfil_permite(p_modulo text, p_acao text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    public.sou_admin()
    or (
      public.eu() is not null
      and case
        when exists (
          select 1 from public.overrides_permissao o
          where o.dados ->> 'usuarioId' = public.eu() and o.dados ->> 'modulo' = p_modulo
            and o.dados ->> 'acao' = p_acao and o.dados ->> 'efeito' = 'revogar'
        ) then false
        when exists (
          select 1 from public.overrides_permissao o
          where o.dados ->> 'usuarioId' = public.eu() and o.dados ->> 'modulo' = p_modulo
            and o.dados ->> 'acao' = p_acao and o.dados ->> 'efeito' = 'conceder'
        ) then true
        else coalesce((
          select (p.dados -> 'permissoes' -> p_modulo ->> p_acao)::boolean
          from public.usuarios_app u join public.perfis p on p.id = u.dados ->> 'perfilId'
          where u.id = public.eu()
        ), false)
      end
    ),
    false
  )
$$;

-- Atua na obra quem está na equipe, é o engenheiro escolhido nela, ou é do financeiro.
create or replace function public.atua_na_obra(p_obra text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    public.sou_admin()
    or (
      public.eu() is not null
      and (
        exists (select 1 from public.usuarios_app u where u.id = public.eu() and u.dados -> 'obraIds' @> to_jsonb(p_obra))
        or public.perfil_codigo() = 'financeiro'
        or exists (
          select 1 from public.obras o join public.pessoas pe on pe.id = o.dados ->> 'engenheiroId'
          where o.id = p_obra and pe.dados ->> 'usuarioId' = public.eu()
        )
      )
    ),
    false
  )
$$;

-- ---------------------------------------------------------------- carimbo de data

create or replace function public.carimbar() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em = now();
  return new;
end
$$;

-- ---------------------------------------------------------------- proteção dos usuários
-- A regra de linha não separa campos. Este gatilho impede que alguém se promova ou mude
-- o que só o administrador mudaria.

create or replace function public.proteger_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  antigo jsonb := case when tg_op = 'UPDATE' then old.dados else '{}'::jsonb end;
begin
  -- Sem login (painel do Supabase ou servidor): quem chega aqui já tem acesso total ao banco.
  if auth.uid() is null then return new; end if;
  if public.sou_admin() then return new; end if;
  if coalesce(new.dados ->> 'administradorGeral', 'false') <> coalesce(antigo ->> 'administradorGeral', 'false') then
    raise exception 'Só o administrador geral define o administrador geral.';
  end if;
  if tg_op = 'INSERT' and not public.perfil_permite('usuarios', 'lancar') then
    raise exception 'Sem permissão para criar usuários.';
  end if;
  if not public.perfil_permite('usuarios', 'lancar') and (
    coalesce(new.dados -> 'perfilId', 'null'::jsonb) is distinct from coalesce(antigo -> 'perfilId', 'null'::jsonb)
    or coalesce(new.dados -> 'obraIds', 'null'::jsonb) is distinct from coalesce(antigo -> 'obraIds', 'null'::jsonb)
    or coalesce(new.dados -> 'fornecedorId', 'null'::jsonb) is distinct from coalesce(antigo -> 'fornecedorId', 'null'::jsonb)
    or coalesce(new.dados -> 'email', 'null'::jsonb) is distinct from coalesce(antigo -> 'email', 'null'::jsonb)
  ) then
    raise exception 'Sem permissão para alterar perfil, obras ou e-mail.';
  end if;
  if not (public.perfil_permite('usuarios', 'lancar') or public.perfil_permite('usuarios', 'aprovar')) and (
    coalesce(new.dados -> 'ativo', 'null'::jsonb) is distinct from coalesce(antigo -> 'ativo', 'null'::jsonb)
    or coalesce(new.dados -> 'bloqueado', 'null'::jsonb) is distinct from coalesce(antigo -> 'bloqueado', 'null'::jsonb)
    or coalesce(new.dados -> 'sessaoVersao', 'null'::jsonb) is distinct from coalesce(antigo -> 'sessaoVersao', 'null'::jsonb)
  ) then
    raise exception 'Sem permissão para ativar, inativar ou bloquear.';
  end if;
  return new;
end
$$;

drop trigger if exists proteger_usuario on public.usuarios_app;
create trigger proteger_usuario before insert or update on public.usuarios_app
  for each row execute function public.proteger_usuario();

-- ---------------------------------------------------------------- regras de linha

do $$
declare
  t text;
begin
  foreach t in array array[
    'usuarios_app', 'perfis', 'overrides_permissao', 'pessoas', 'tipos_documento', 'revogacoes_documento',
    'configuracao', 'horas_avisos', 'obras', 'unidades', 'etapas', 'avancos', 'diarios', 'documentos', 'revisoes_documento'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop trigger if exists carimbar on public.%I', t);
    execute format('create trigger carimbar before insert or update on public.%I for each row execute function public.carimbar()', t);
    execute format('drop policy if exists %I on public.%I', t || '_ler', t);
    execute format('drop policy if exists %I on public.%I', t || '_criar', t);
    execute format('drop policy if exists %I on public.%I', t || '_alterar', t);
    execute format('drop policy if exists %I on public.%I', t || '_apagar', t);
  end loop;
end
$$;

-- Leitura livre para quem está ativo: o app precisa disso para calcular as permissões.
create policy usuarios_app_ler on public.usuarios_app for select to authenticated using (public.eu() is not null);
create policy usuarios_app_criar on public.usuarios_app for insert to authenticated with check (public.perfil_permite('usuarios', 'lancar'));
create policy usuarios_app_alterar on public.usuarios_app for update to authenticated
  using (public.perfil_permite('usuarios', 'lancar') or public.perfil_permite('usuarios', 'aprovar') or id = public.eu())
  with check (public.perfil_permite('usuarios', 'lancar') or public.perfil_permite('usuarios', 'aprovar') or id = public.eu());
create policy usuarios_app_apagar on public.usuarios_app for delete to authenticated using (public.sou_admin());

create policy perfis_ler on public.perfis for select to authenticated using (public.eu() is not null);
create policy perfis_criar on public.perfis for insert to authenticated with check (public.perfil_permite('usuarios', 'lancar'));
create policy perfis_alterar on public.perfis for update to authenticated using (public.perfil_permite('usuarios', 'lancar')) with check (public.perfil_permite('usuarios', 'lancar'));
create policy perfis_apagar on public.perfis for delete to authenticated using (public.perfil_permite('usuarios', 'lancar'));

create policy overrides_permissao_ler on public.overrides_permissao for select to authenticated using (public.eu() is not null);
create policy overrides_permissao_criar on public.overrides_permissao for insert to authenticated with check (public.perfil_permite('usuarios', 'lancar'));
create policy overrides_permissao_alterar on public.overrides_permissao for update to authenticated using (public.perfil_permite('usuarios', 'lancar')) with check (public.perfil_permite('usuarios', 'lancar'));
create policy overrides_permissao_apagar on public.overrides_permissao for delete to authenticated using (public.perfil_permite('usuarios', 'lancar'));

create policy tipos_documento_ler on public.tipos_documento for select to authenticated using (public.eu() is not null);
create policy tipos_documento_criar on public.tipos_documento for insert to authenticated with check (public.perfil_permite('tipos_documento', 'lancar'));
create policy tipos_documento_alterar on public.tipos_documento for update to authenticated using (public.perfil_permite('tipos_documento', 'lancar')) with check (public.perfil_permite('tipos_documento', 'lancar'));
create policy tipos_documento_apagar on public.tipos_documento for delete to authenticated using (public.perfil_permite('tipos_documento', 'lancar'));

-- Parceiros têm Pix e conta no mesmo registro, por isso só lê quem vê parceiros ou dados bancários.
create policy pessoas_ler on public.pessoas for select to authenticated
  using (public.perfil_permite('fornecedores', 'ver') or public.perfil_permite('dados_bancarios', 'ver'));
create policy pessoas_criar on public.pessoas for insert to authenticated with check (public.perfil_permite('fornecedores', 'lancar'));
create policy pessoas_alterar on public.pessoas for update to authenticated using (public.perfil_permite('fornecedores', 'lancar')) with check (public.perfil_permite('fornecedores', 'lancar'));
create policy pessoas_apagar on public.pessoas for delete to authenticated using (public.perfil_permite('fornecedores', 'excluir'));

create policy revogacoes_documento_ler on public.revogacoes_documento for select to authenticated using (public.eu() is not null);
create policy revogacoes_documento_criar on public.revogacoes_documento for insert to authenticated with check (public.perfil_permite('usuarios', 'lancar'));
create policy revogacoes_documento_alterar on public.revogacoes_documento for update to authenticated using (public.perfil_permite('usuarios', 'lancar')) with check (public.perfil_permite('usuarios', 'lancar'));
create policy revogacoes_documento_apagar on public.revogacoes_documento for delete to authenticated using (public.perfil_permite('usuarios', 'lancar'));

create policy configuracao_ler on public.configuracao for select to authenticated using (public.eu() is not null);
create policy configuracao_criar on public.configuracao for insert to authenticated with check (public.sou_admin() or public.perfil_permite('configuracao_empresa', 'lancar'));
create policy configuracao_alterar on public.configuracao for update to authenticated using (public.sou_admin() or public.perfil_permite('configuracao_empresa', 'lancar')) with check (public.sou_admin() or public.perfil_permite('configuracao_empresa', 'lancar'));
create policy configuracao_apagar on public.configuracao for delete to authenticated using (public.sou_admin());

-- Cada pessoa grava só o próprio horário de aviso (id = id do usuário).
create policy horas_avisos_ler on public.horas_avisos for select to authenticated using (public.sou_admin() or id = public.eu());
create policy horas_avisos_criar on public.horas_avisos for insert to authenticated with check (id = public.eu());
create policy horas_avisos_alterar on public.horas_avisos for update to authenticated using (id = public.eu()) with check (id = public.eu());
create policy horas_avisos_apagar on public.horas_avisos for delete to authenticated using (public.sou_admin());

-- Obras
create policy obras_ler on public.obras for select to authenticated using (public.perfil_permite('obras', 'ver') and public.atua_na_obra(id));
create policy obras_criar on public.obras for insert to authenticated
  with check (public.sou_admin() or (public.perfil_permite('obras', 'lancar') and coalesce(public.perfil_codigo(), '') <> 'engenheiro'));
create policy obras_alterar on public.obras for update to authenticated
  using (public.perfil_permite('obras', 'lancar') and public.atua_na_obra(id))
  with check (public.perfil_permite('obras', 'lancar') and public.atua_na_obra(id));
create policy obras_apagar on public.obras for delete to authenticated using (public.sou_admin());

-- Unidades, etapas, avanços e diários: dependem do módulo e da obra.
create policy unidades_ler on public.unidades for select to authenticated using (public.perfil_permite('unidades', 'ver') and public.atua_na_obra(obra_id));
create policy unidades_criar on public.unidades for insert to authenticated with check (public.perfil_permite('unidades', 'lancar') and public.atua_na_obra(obra_id));
create policy unidades_alterar on public.unidades for update to authenticated using (public.perfil_permite('unidades', 'lancar') and public.atua_na_obra(obra_id)) with check (public.perfil_permite('unidades', 'lancar') and public.atua_na_obra(obra_id));
create policy unidades_apagar on public.unidades for delete to authenticated using (public.perfil_permite('unidades', 'lancar') and public.atua_na_obra(obra_id));

create policy etapas_ler on public.etapas for select to authenticated using (public.perfil_permite('etapas', 'ver') and public.atua_na_obra(obra_id));
create policy etapas_criar on public.etapas for insert to authenticated with check (public.perfil_permite('etapas', 'lancar') and public.atua_na_obra(obra_id));
create policy etapas_alterar on public.etapas for update to authenticated using (public.perfil_permite('etapas', 'lancar') and public.atua_na_obra(obra_id)) with check (public.perfil_permite('etapas', 'lancar') and public.atua_na_obra(obra_id));
create policy etapas_apagar on public.etapas for delete to authenticated using (public.perfil_permite('etapas', 'lancar') and public.atua_na_obra(obra_id));

create policy avancos_ler on public.avancos for select to authenticated using (public.perfil_permite('avanco', 'ver') and public.atua_na_obra(obra_id));
create policy avancos_criar on public.avancos for insert to authenticated with check (public.perfil_permite('avanco', 'lancar') and public.atua_na_obra(obra_id));
create policy avancos_alterar on public.avancos for update to authenticated using (public.perfil_permite('avanco', 'lancar') and public.atua_na_obra(obra_id)) with check (public.perfil_permite('avanco', 'lancar') and public.atua_na_obra(obra_id));
create policy avancos_apagar on public.avancos for delete to authenticated using (public.sou_admin());

create policy diarios_ler on public.diarios for select to authenticated using (public.perfil_permite('diario', 'ver') and public.atua_na_obra(obra_id));
create policy diarios_criar on public.diarios for insert to authenticated with check (public.perfil_permite('diario', 'lancar') and public.atua_na_obra(obra_id));
create policy diarios_alterar on public.diarios for update to authenticated using (public.perfil_permite('diario', 'lancar') and public.atua_na_obra(obra_id)) with check (public.perfil_permite('diario', 'lancar') and public.atua_na_obra(obra_id));
create policy diarios_apagar on public.diarios for delete to authenticated using (public.sou_admin());

-- Documentos: da empresa ou da obra, cada um com o seu módulo.
create policy documentos_ler on public.documentos for select to authenticated using (
  (dados ->> 'ambito' = 'EMPRESA' and public.perfil_permite('documentos_empresa', 'ver'))
  or (dados ->> 'ambito' = 'OBRA' and public.perfil_permite('documentos_obra', 'ver') and public.atua_na_obra(obra_id))
);
create policy documentos_criar on public.documentos for insert to authenticated with check (
  (dados ->> 'ambito' = 'EMPRESA' and public.perfil_permite('documentos_empresa', 'lancar'))
  or (dados ->> 'ambito' = 'OBRA' and public.perfil_permite('documentos_obra', 'lancar') and public.atua_na_obra(obra_id))
);
create policy documentos_alterar on public.documentos for update to authenticated using (
  (dados ->> 'ambito' = 'EMPRESA' and public.perfil_permite('documentos_empresa', 'lancar'))
  or (dados ->> 'ambito' = 'OBRA' and public.perfil_permite('documentos_obra', 'lancar') and public.atua_na_obra(obra_id))
) with check (
  (dados ->> 'ambito' = 'EMPRESA' and public.perfil_permite('documentos_empresa', 'lancar'))
  or (dados ->> 'ambito' = 'OBRA' and public.perfil_permite('documentos_obra', 'lancar') and public.atua_na_obra(obra_id))
);
create policy documentos_apagar on public.documentos for delete to authenticated using (
  (dados ->> 'ambito' = 'EMPRESA' and public.perfil_permite('documentos_empresa', 'excluir'))
  or (dados ->> 'ambito' = 'OBRA' and public.perfil_permite('documentos_obra', 'excluir') and public.atua_na_obra(obra_id))
);

-- Revisões seguem o documento: quem vê o documento vê as revisões dele.
create policy revisoes_documento_ler on public.revisoes_documento for select to authenticated
  using (exists (select 1 from public.documentos d where d.id = dados ->> 'documentoId'));
create policy revisoes_documento_criar on public.revisoes_documento for insert to authenticated
  with check (exists (select 1 from public.documentos d where d.id = dados ->> 'documentoId')
    and (public.perfil_permite('documentos_empresa', 'lancar') or public.perfil_permite('documentos_obra', 'lancar')));
create policy revisoes_documento_alterar on public.revisoes_documento for update to authenticated
  using (exists (select 1 from public.documentos d where d.id = dados ->> 'documentoId')
    and (public.perfil_permite('documentos_empresa', 'excluir') or public.perfil_permite('documentos_obra', 'excluir') or public.perfil_permite('documentos_obra', 'lancar')))
  with check (exists (select 1 from public.documentos d where d.id = dados ->> 'documentoId'));
create policy revisoes_documento_apagar on public.revisoes_documento for delete to authenticated using (public.sou_admin());

-- ---------------------------------------------------------------- permissões de acesso à API
-- O projeto foi criado sem expor tabelas novas. Aqui se libera só para quem fez login.

revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from public, anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.usuarios_app, public.perfis, public.overrides_permissao, public.pessoas, public.tipos_documento,
  public.revogacoes_documento, public.configuracao, public.horas_avisos, public.obras, public.unidades,
  public.etapas, public.avancos, public.diarios, public.documentos, public.revisoes_documento
  to authenticated;
-- A função do servidor (chave secreta) pula as regras de linha, mas precisa da permissão básica.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
grant execute on function public.eu(), public.sou_admin(), public.perfil_codigo(),
  public.perfil_permite(text, text), public.atua_na_obra(text) to authenticated;

-- ---------------------------------------------------------------- arquivos (fotos e documentos)
-- Bucket privado. Caminhos:
--   empresa/...                      logo e arquivos da empresa
--   usuarios/<usuario>/foto          foto de perfil
--   obras/<obra>/...                 fotos do diário e documentos da obra

insert into storage.buckets (id, name, public)
values ('as-obras', 'as-obras', false)
on conflict (id) do nothing;

drop policy if exists "as_obras_ler" on storage.objects;
drop policy if exists "as_obras_criar" on storage.objects;
drop policy if exists "as_obras_alterar" on storage.objects;
drop policy if exists "as_obras_apagar" on storage.objects;

create policy "as_obras_ler" on storage.objects for select to authenticated using (
  bucket_id = 'as-obras' and public.eu() is not null and (
    name like 'empresa/%'
    or name like 'usuarios/%'
    or (name like 'obras/%' and public.atua_na_obra((storage.foldername(name))[2]))
  )
);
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
create policy "as_obras_apagar" on storage.objects for delete to authenticated using (
  bucket_id = 'as-obras' and public.sou_admin()
);
