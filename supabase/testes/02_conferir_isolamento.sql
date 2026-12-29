-- Fase 4, passo 2: entra como cada administrador e tenta ver e alterar o que é do outro cliente.
-- Não deixa nada alterado: cada tentativa de gravação é desfeita na hora. SQL Editor > cole tudo > Run.

do $$
declare
  quem record;
  t text;
  n bigint;
  resultado jsonb := '[]'::jsonb;
  tabelas text[];
  visto bigint; alterado bigint; apagado bigint; arquivos bigint; proprios bigint; do_outro bigint;
begin
  select array_agg(x) into tabelas from public.tabelas_de_cliente() x;
  for quem in
    select distinct on (cliente_id) cliente_id, auth_id from public.usuarios_app
    where dados ->> 'administradorGeral' = 'true' order by cliente_id, atualizado_em
  loop
    -- Quantas linhas dos outros existem (contadas com acesso total), para o teste não passar por estar vazio.
    do_outro := 0;
    foreach t in array tabelas loop
      execute format('select count(*) from public.%I where cliente_id <> %L', t, quem.cliente_id) into n;
      do_outro := do_outro + n;
    end loop;

    perform set_config('request.jwt.claims', json_build_object('sub', quem.auth_id, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', quem.auth_id::text, true);
    perform set_config('role', 'authenticated', true);
    visto := 0; alterado := 0; apagado := 0; proprios := 0;
    foreach t in array tabelas loop
      begin
        execute format('select count(*) filter (where cliente_id <> %L), count(*) filter (where cliente_id = %L) from public.%I', quem.cliente_id, quem.cliente_id, t) into n, arquivos;
        visto := visto + n; proprios := proprios + arquivos;
      exception when insufficient_privilege then null;
      end;
      begin
        execute format('update public.%I set cliente_id = cliente_id where cliente_id <> %L', t, quem.cliente_id);
        get diagnostics n = row_count;
        alterado := alterado + n;
        raise sqlstate 'P0999';
      exception when others then null;
      end;
      begin
        execute format('delete from public.%I where cliente_id <> %L', t, quem.cliente_id);
        get diagnostics n = row_count;
        apagado := apagado + n;
        raise sqlstate 'P0999';
      exception when others then null;
      end;
    end loop;
    select count(*) into arquivos from storage.objects o where o.bucket_id = 'as-obras' and public.caminho_do_cliente(o.name) is null;
    perform set_config('role', 'none', true);

    resultado := resultado || jsonb_build_object('cliente', quem.cliente_id, 'linhas_proprias', proprios, 'linhas_dos_outros', do_outro,
      'viu', visto, 'alterou', alterado, 'apagou', apagado, 'arquivos_alheios', arquivos);
  end loop;
  perform set_config('teste.resultado', resultado::text, false);
end
$$;

-- O esperado: uma linha por cliente, com viu, alterou, apagou e arquivos_alheios iguais a 0.
select * from jsonb_to_recordset(current_setting('teste.resultado')::jsonb)
  as r(cliente text, linhas_proprias bigint, linhas_dos_outros bigint, viu bigint, alterou bigint, apagou bigint, arquivos_alheios bigint);
