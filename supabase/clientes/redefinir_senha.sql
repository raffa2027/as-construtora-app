-- DEFINIR UMA SENHA PROVISÓRIA (quando a pessoa esqueceu a própria senha)
-- Troque os dois textos abaixo, cole no SQL Editor e clique em Run.
-- No próximo acesso o aplicativo pede uma senha nova. Não salve este comando com a senha.

do $$
declare
  v_email constant text := 'email@daempresa.com.br';
  v_senha constant text := 'escreva-aqui';   -- 10 caracteres ou mais, com letras e números
  v_id uuid;
begin
  if v_senha = 'escreva-aqui' or length(v_senha) < 10 or v_senha !~ '[A-Za-z]' or v_senha !~ '[0-9]' then
    raise exception 'Escreva a senha provisória: 10 caracteres ou mais, com letras e números.';
  end if;
  select id into v_id from auth.users where lower(email) = lower(v_email);
  if v_id is null then raise exception 'Não existe acesso com o e-mail %.', v_email; end if;
  update auth.users set encrypted_password = extensions.crypt(v_senha, extensions.gen_salt('bf')), updated_at = now() where id = v_id;
  update public.usuarios_app set dados = dados || '{"trocaSenhaObrigatoria": true}'::jsonb, atualizado_em = now() where auth_id = v_id;
end
$$;

select 'Senha provisória definida' as resultado;
