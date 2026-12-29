-- A&S Obras: banco compartilhado, fase 2 (cada cliente só enxerga e altera o que é dele).
--
-- Como executar: ANTES, atualize o app em todos os aparelhos (a versão antiga deixa de gravar depois disto).
-- Depois: Supabase > SQL Editor > New query > cole tudo > Run. Pode ser executado de novo; não apaga dados.
-- NÃO cadastre um segundo cliente antes da fase 3 (arquivos e criação de usuários).
--
-- Para desfazer só a trava, em caso de problema:
--   do $$ declare t text; begin for t in select public.tabelas_de_cliente() loop
--     execute format('drop policy if exists so_do_cliente on public.%I', t); end loop; end $$;

-- ---------------------------------------------------------------- cópia dos dados antes da mudança

do $$
declare
  t text;
begin
  if to_regnamespace('copia_antes_da_trava') is not null then return; end if;
  create schema copia_antes_da_trava;
  revoke all on schema copia_antes_da_trava from public, anon, authenticated;
  for t in select public.tabelas_de_cliente() loop
    execute format('create table copia_antes_da_trava.%I as table public.%I', t, t);
  end loop;
end
$$;

-- ---------------------------------------------------------------- o cliente de quem está usando

-- Com login, o cliente é o do cadastro da pessoa; sem cadastro, nenhum.
create or replace function public.cliente_atual() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then (select min(c.id) from public.clientes c having count(*) = 1)
    else (select u.cliente_id from public.usuarios_app u where u.auth_id = auth.uid())
  end
$$;

-- ---------------------------------------------------------------- funções que passam por cima das travas

-- Rodam com os direitos do dono, então filtram o cliente por conta própria.
create or replace function public.perfil_codigo() returns text
language sql stable security definer set search_path = '' as $$
  select p.dados ->> 'codigo'
  from public.usuarios_app u
  join public.perfis p on p.cliente_id = u.cliente_id and p.id = u.dados ->> 'perfilId'
  where u.auth_id = auth.uid() and public.eu() is not null
$$;

create or replace function public.perfil_permite(p_modulo text, p_acao text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    public.sou_admin()
    or (
      public.eu() is not null
      and case
        when exists (
          select 1 from public.overrides_permissao o
          where o.cliente_id = public.cliente_atual() and o.dados ->> 'usuarioId' = public.eu()
            and o.dados ->> 'modulo' = p_modulo and o.dados ->> 'acao' = p_acao and o.dados ->> 'efeito' = 'revogar'
        ) then false
        when exists (
          select 1 from public.overrides_permissao o
          where o.cliente_id = public.cliente_atual() and o.dados ->> 'usuarioId' = public.eu()
            and o.dados ->> 'modulo' = p_modulo and o.dados ->> 'acao' = p_acao and o.dados ->> 'efeito' = 'conceder'
        ) then true
        else coalesce((
          select (p.dados -> 'permissoes' -> p_modulo ->> p_acao)::boolean
          from public.usuarios_app u
          join public.perfis p on p.cliente_id = u.cliente_id and p.id = u.dados ->> 'perfilId'
          where u.auth_id = auth.uid()
        ), false)
      end
    ),
    false
  )
$$;

create or replace function public.atua_na_obra(p_obra text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    public.sou_admin()
    or (
      public.eu() is not null
      and (
        exists (select 1 from public.usuarios_app u where u.auth_id = auth.uid() and u.dados -> 'obraIds' @> to_jsonb(p_obra))
        or public.perfil_codigo() = 'financeiro'
        or exists (
          select 1 from public.obras o
          join public.pessoas pe on pe.cliente_id = o.cliente_id and pe.id = o.dados ->> 'engenheiroId'
          where o.cliente_id = public.cliente_atual() and o.id = p_obra and pe.dados ->> 'usuarioId' = public.eu()
        )
      )
    ),
    false
  )
$$;

create or replace function public.obra_mostra_todas_as_contas(p_obra text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select o.dados ->> 'contasAPagarDoEngenheiro' from public.obras o
    where o.cliente_id = public.cliente_atual() and o.id = p_obra
  ), 'todas') <> 'lancadas'
$$;

create or replace function public.despesas_conferir() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  limite numeric;
  usado numeric;
begin
  if auth.uid() is null or public.perfil_permite('pedidos', 'aprovar') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if coalesce(new.dados ->> 'obraId', '') = '' then
      raise exception 'As despesas da empresa são só do administrador.';
    end if;
    if new.dados ->> 'criadoPorId' is distinct from public.eu() then
      raise exception 'A despesa tem de ser lançada em nome de quem a está lançando.';
    end if;
    if new.dados ->> 'situacao' = 'a_pagar' then
      if jsonb_array_length(coalesce(new.dados -> 'anexos', '[]'::jsonb)) = 0 and coalesce(new.dados ->> 'parcelaNumero', '1') = '1' then
        raise exception 'Anexe a foto ou o PDF da conta.';
      end if;
    else
      if new.dados -> 'pagoPorEngenheiro' ->> 'id' is distinct from public.eu() then
        raise exception 'Escolha "A pagar" ou "Paga pelo engenheiro". A despesa paga pela empresa é lançada pelo administrador.';
      end if;
      if btrim(coalesce(new.dados ->> 'recebedor', '')) = '' then
        raise exception 'Diga quem recebeu o pagamento.';
      end if;
      if new.dados -> 'reembolso' ->> 'situacao' is distinct from 'a_reembolsar' then
        raise exception 'A despesa paga pelo engenheiro nasce a reembolsar.';
      end if;
      select coalesce((o.dados ->> 'limiteMensalEngenheiro')::numeric, 0) into limite from public.obras o
        where o.cliente_id = public.cliente_atual() and o.id = new.dados ->> 'obraId';
      select coalesce(sum((d.dados ->> 'valor')::numeric), 0) into usado from public.despesas d
        where d.cliente_id = public.cliente_atual() and d.obra_id = new.dados ->> 'obraId' and d.id <> new.id
          and d.dados -> 'pagoPorEngenheiro' ->> 'id' = public.eu() and d.dados ->> 'criadoPorId' = public.eu()
          and substr(d.dados ->> 'data', 1, 7) = substr(new.dados ->> 'data', 1, 7);
      if usado + (new.dados ->> 'valor')::numeric > coalesce(limite, 0) + 0.004 then
        raise exception 'Passa do limite do mês para pagamentos feitos pelo engenheiro. Fale com o administrador.';
      end if;
    end if;
  end if;
  if tg_op = 'UPDATE' then
    if (new.dados - 'anexos' - 'atualizadoEm') is distinct from (old.dados - 'anexos' - 'atualizadoEm') then
      raise exception 'Só o administrador corrige uma despesa lançada. Você pode acrescentar anexos.';
    end if;
    if jsonb_array_length(coalesce(new.dados -> 'anexos', '[]'::jsonb)) < jsonb_array_length(coalesce(old.dados -> 'anexos', '[]'::jsonb)) then
      raise exception 'Só o administrador remove um anexo da despesa.';
    end if;
  end if;
  return new;
end $$;

create or replace function public.mensagens_guardar_original() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (old.dados -> 'apagada') is null and (new.dados -> 'apagada') is not null then
    insert into public.mensagens_apagadas (id, dados)
    values (old.id, jsonb_build_object(
      'id', old.id, 'obraId', old.dados -> 'obraId', 'remetenteId', old.dados -> 'remetenteId',
      'texto', coalesce(old.dados -> 'texto', '""'::jsonb), 'anexos', coalesce(old.dados -> 'anexos', '[]'::jsonb)))
    on conflict (cliente_id, id) do nothing;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- cada cliente com os próprios códigos

-- Dois clientes podem ter o mesmo código (a configuração "app", os perfis de fábrica).
-- O cadastro de usuários continua com código único em todo o sistema.
do $$
declare
  t text;
  chave record;
begin
  for t in select public.tabelas_de_cliente() loop
    continue when t = 'usuarios_app';
    select c.conname, pg_get_constraintdef(c.oid) as definicao into chave
    from pg_constraint c where c.conrelid = format('public.%I', t)::regclass and c.contype = 'p';
    continue when chave.definicao like '%cliente_id%';
    if chave.conname is not null then
      execute format('alter table public.%I drop constraint %I', t, chave.conname);
    end if;
    execute format('alter table public.%I add primary key (cliente_id, id)', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------- a trava

-- "Restritiva": vale junto com as regras de cada tela, que continuam como estão.
do $$
declare
  t text;
begin
  for t in select public.tabelas_de_cliente() loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists so_do_cliente on public.%I', t);
    execute format('create policy so_do_cliente on public.%I as restrictive for all to authenticated using (cliente_id = (select public.cliente_atual())) with check (cliente_id = (select public.cliente_atual()))', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------- SINAPI: todos consultam, só o dono do sistema grava

do $$
declare
  t text;
begin
  foreach t in array array['sinapi_referencia', 'sinapi_item'] loop
    execute format('drop policy if exists so_o_dono_inclui on public.%I', t);
    execute format('drop policy if exists so_o_dono_altera on public.%I', t);
    execute format('drop policy if exists so_o_dono_apaga on public.%I', t);
    execute format('create policy so_o_dono_inclui on public.%I as restrictive for insert to authenticated with check ((select public.cliente_atual()) = ''cliente-1'')', t);
    execute format('create policy so_o_dono_altera on public.%I as restrictive for update to authenticated using ((select public.cliente_atual()) = ''cliente-1'')', t);
    execute format('create policy so_o_dono_apaga on public.%I as restrictive for delete to authenticated using ((select public.cliente_atual()) = ''cliente-1'')', t);
  end loop;
end
$$;

create or replace function public.sinapi_publicar(p_mes text, p_insumos integer, p_composicoes integer) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_insumos integer;
  v_composicoes integer;
begin
  if not public.sou_admin() or public.cliente_atual() is distinct from 'cliente-1' then
    raise exception 'Só o dono do sistema publica a tabela SINAPI.';
  end if;
  select count(*) into v_insumos from public.sinapi_item where mes = p_mes and tipo = 'insumo';
  select count(*) into v_composicoes from public.sinapi_item where mes = p_mes and tipo = 'composicao';
  if v_insumos <> p_insumos or v_composicoes <> p_composicoes then
    raise exception 'A carga ficou incompleta: esperava % insumos e % composições, chegaram % e %.', p_insumos, p_composicoes, v_insumos, v_composicoes;
  end if;
  update public.sinapi_referencia set atual = false where atual and mes <> p_mes;
  update public.sinapi_referencia set atual = true, situacao = 'pronta', insumos = p_insumos, composicoes = p_composicoes where mes = p_mes;
end;
$$;

-- ---------------------------------------------------------------- conferência

-- O resultado deve ser: tabelas = travadas, e chaves_por_cliente = tabelas menos 1 (o cadastro de usuários).
select
  (select count(*) from public.tabelas_de_cliente()) as tabelas,
  (select count(*) from pg_policies where schemaname = 'public' and policyname = 'so_do_cliente') as travadas,
  (select count(*) from pg_constraint c join pg_namespace n on n.oid = c.connamespace
    where n.nspname = 'public' and c.contype = 'p' and pg_get_constraintdef(c.oid) like '%cliente_id%') as chaves_por_cliente;
