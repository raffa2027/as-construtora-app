-- Fase 4, passo 1: cria o cliente 2, só para testar o isolamento.
-- Antes: Supabase > Authentication > Users > Add user > Create new user,
--   e-mail teste.cliente2@exemplo.com, uma senha sua, marcando "Auto Confirm User".
-- Depois: SQL Editor > cole tudo > Run. Pode repetir.

do $$
declare
  v_email constant text := 'teste.cliente2@exemplo.com';
  v_id uuid;
  t text;
  colunas text;
begin
  select id into v_id from auth.users where email = v_email;
  if v_id is null then raise exception 'Crie primeiro o usuário % em Authentication.', v_email; end if;
  if exists (select 1 from public.usuarios_app where auth_id = v_id and cliente_id <> 'cliente-2') then
    raise exception 'Este e-mail já pertence a outro cliente.';
  end if;
  insert into public.clientes (id, nome) values ('cliente-2', 'Cliente de teste') on conflict (id) do nothing;

  -- Os cadastros de fábrica, copiados do cliente 1 (nenhum dado de obra, pessoa ou dinheiro).
  foreach t in array array['perfis', 'tipos_documento', 'grupos_despesa', 'categorias_despesa', 'condicoes_pagamento', 'tipos_material'] loop
    execute format('insert into public.%I (id, dados, cliente_id) select id, dados, ''cliente-2'' from public.%I where cliente_id = ''cliente-1'' on conflict (cliente_id, id) do nothing', t, t);
  end loop;

  insert into public.usuarios_app (id, auth_id, dados, cliente_id)
  values (v_id::text, v_id, jsonb_build_object(
    'id', v_id::text, 'nome', 'Teste Cliente 2', 'email', v_email, 'perfilId', 'perfil-admin', 'ativo', true,
    'administradorGeral', true, 'obraIds', '[]'::jsonb, 'fornecedorId', null, 'foto', null, 'apagarFoto', false,
    'trocaSenhaObrigatoria', false, 'bloqueado', false, 'tentativasFalhas', 0, 'bloqueioAte', null, 'sessaoVersao', 0
  ), 'cliente-2')
  on conflict (id) do nothing;
end
$$;

-- O resultado deve ser: clientes = 2, usuarios_do_teste = 1.
select (select count(*) from public.clientes) as clientes,
  (select count(*) from public.usuarios_app where cliente_id = 'cliente-2') as usuarios_do_teste;
