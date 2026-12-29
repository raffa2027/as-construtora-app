-- A&S Obras: banco compartilhado, fase 3 (arquivos e usuários de cada cliente).
--
-- Como executar: Supabase > SQL Editor > New query > cole tudo > Run. Pode ser executado de novo; não apaga nada.
-- Depois, publique de novo a função gerir-usuarios (Edge Functions).
--
-- Os arquivos do cliente 1 ficam onde sempre estiveram. Os dos outros ficam em c/<cliente>/...

alter table public.clientes drop constraint if exists clientes_id_simples;
alter table public.clientes add constraint clientes_id_simples check (id ~ '^[a-z0-9-]+$');

-- O caminho do arquivo dentro da pasta do cliente de quem pede. Nulo quando o arquivo é de outro cliente.
create or replace function public.caminho_do_cliente(p_nome text) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when public.cliente_atual() = 'cliente-1' then case when p_nome like 'c/%' then null else p_nome end
    when starts_with(p_nome, 'c/' || public.cliente_atual() || '/') then substr(p_nome, length('c/' || public.cliente_atual() || '/') + 1)
  end
$$;
revoke all on function public.caminho_do_cliente(text) from public, anon;
grant execute on function public.caminho_do_cliente(text) to authenticated, service_role;

drop policy if exists "as_obras_ler" on storage.objects;
drop policy if exists "as_obras_criar" on storage.objects;
drop policy if exists "as_obras_alterar" on storage.objects;
drop policy if exists "as_obras_apagar" on storage.objects;

-- As mesmas regras de antes, agora olhando o caminho dentro da pasta do cliente.
create policy "as_obras_ler" on storage.objects for select to authenticated using (
  bucket_id = 'as-obras' and public.eu() is not null and (
    (public.caminho_do_cliente(name) like 'empresa/%' and ((public.caminho_do_cliente(name) not like 'empresa/despesas/%' and public.caminho_do_cliente(name) not like 'empresa/servico/%') or public.sou_admin()))
    or public.caminho_do_cliente(name) like 'usuarios/%'
    or (public.caminho_do_cliente(name) like 'obras/%' and public.atua_na_obra((storage.foldername(public.caminho_do_cliente(name)))[2]))
  )
);
create policy "as_obras_criar" on storage.objects for insert to authenticated with check (
  bucket_id = 'as-obras' and public.eu() is not null and (
    (public.caminho_do_cliente(name) like 'empresa/%' and public.caminho_do_cliente(name) not like 'empresa/despesas/%' and public.caminho_do_cliente(name) not like 'empresa/servico/%' and public.perfil_permite('configuracao_empresa', 'lancar'))
    or (public.caminho_do_cliente(name) like 'empresa/documentos/%' and public.perfil_permite('documentos_empresa', 'lancar'))
    or ((public.caminho_do_cliente(name) like 'empresa/despesas/%' or public.caminho_do_cliente(name) like 'empresa/servico/%') and public.sou_admin())
    or (public.caminho_do_cliente(name) like 'usuarios/' || public.eu() || '/%')
    or (public.caminho_do_cliente(name) like 'obras/%' and public.atua_na_obra((storage.foldername(public.caminho_do_cliente(name)))[2]))
  )
);
create policy "as_obras_alterar" on storage.objects for update to authenticated using (
  bucket_id = 'as-obras' and public.eu() is not null and (
    (public.caminho_do_cliente(name) like 'empresa/%' and public.caminho_do_cliente(name) not like 'empresa/despesas/%' and public.caminho_do_cliente(name) not like 'empresa/servico/%' and public.perfil_permite('configuracao_empresa', 'lancar'))
    or (public.caminho_do_cliente(name) like 'empresa/documentos/%' and public.perfil_permite('documentos_empresa', 'lancar'))
    or ((public.caminho_do_cliente(name) like 'empresa/despesas/%' or public.caminho_do_cliente(name) like 'empresa/servico/%') and public.sou_admin())
    or (public.caminho_do_cliente(name) like 'usuarios/' || public.eu() || '/%')
    or (public.caminho_do_cliente(name) like 'obras/%' and public.atua_na_obra((storage.foldername(public.caminho_do_cliente(name)))[2]))
  )
);
create policy "as_obras_apagar" on storage.objects for delete to authenticated using (
  bucket_id = 'as-obras' and public.sou_admin() and public.caminho_do_cliente(name) is not null
);

-- O cadastro de usuário aponta sempre para o próprio login: ninguém "adota" o acesso de outra pessoa.
create or replace function public.usuario_do_proprio_login() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' and new.id <> new.auth_id::text then
    raise exception 'O cadastro de usuário precisa ser do próprio acesso.';
  end if;
  if tg_op = 'UPDATE' and (new.id <> old.id or new.auth_id <> old.auth_id) then
    raise exception 'O acesso de um usuário não muda.';
  end if;
  return new;
end
$$;
drop trigger if exists usuario_do_proprio_login on public.usuarios_app;
create trigger usuario_do_proprio_login before insert or update on public.usuarios_app
  for each row execute function public.usuario_do_proprio_login();

-- O resultado deve ser: regras_de_arquivos = 4.
select count(*) as regras_de_arquivos from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'as_obras_%';
