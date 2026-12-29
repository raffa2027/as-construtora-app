-- CADASTRAR UMA EMPRESA NOVA
-- Antes: Authentication > Users > Add user > Create new user
--   (e-mail da pessoa, uma senha provisória, marque "Auto Confirm User").
-- Depois: troque os três textos abaixo, cole tudo no SQL Editor e clique em Run.

do $$
declare
  v_email        constant text := 'email@daempresa.com.br';   -- o mesmo criado em Authentication
  v_construtora  constant text := 'Nome da construtora';
  v_administrador constant text := 'Nome da pessoa';
  v_id uuid;
begin
  if v_email = 'email@daempresa.com.br' or v_construtora = 'Nome da construtora' or v_administrador = 'Nome da pessoa' then
    raise exception 'Troque o e-mail, o nome da construtora e o nome da pessoa antes de rodar.';
  end if;
  select id into v_id from auth.users where lower(email) = lower(v_email);
  if v_id is null then raise exception 'Crie primeiro o usuário % em Authentication.', v_email; end if;
  if exists (select 1 from public.usuarios_app where auth_id = v_id) then
    raise exception 'O e-mail % já está em uso no aplicativo. Use outro.', v_email;
  end if;
  perform public.criar_cliente('cliente-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8), v_construtora, v_id, lower(v_email), v_administrador);
end
$$;

-- A lista de clientes: a empresa nova deve ser a última.
select c.nome, u.dados ->> 'email' as email, case when c.ativo then 'Ativo' else 'Desativado' end as situacao, c.criado_em::date as desde
from public.clientes c
left join public.usuarios_app u on u.cliente_id = c.id and u.dados ->> 'administradorGeral' = 'true'
order by c.criado_em;
