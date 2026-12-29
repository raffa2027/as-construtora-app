-- Fase 4, passo 3: apaga o cliente de teste e tudo o que é dele. Só mexe no cliente-2.
-- Depois, apague o usuário teste.cliente2@exemplo.com em Authentication > Users.

do $$
declare
  t text;
begin
  for t in select public.tabelas_de_cliente() loop
    execute format('delete from public.%I where cliente_id = ''cliente-2''', t);
  end loop;
  delete from public.clientes where id = 'cliente-2';
end
$$;

-- O resultado deve ser: clientes = 1.
select count(*) as clientes from public.clientes;
