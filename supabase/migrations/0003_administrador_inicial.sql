-- Cria o registro do primeiro administrador. Execute UMA vez, depois do 0001 e do 0002.
--
-- Antes: Supabase > Authentication > Users > Add user > Create new user.
--   Informe o seu e-mail e uma senha, e marque "Auto Confirm User".
-- Depois: troque COLOQUE_SEU_EMAIL_AQUI pelo mesmo e-mail (mantenha as aspas) e clique em Run.
-- Não grave o seu e-mail neste arquivo do projeto: ele vai para o GitHub.

insert into public.usuarios_app (id, auth_id, dados)
select
  u.id::text,
  u.id,
  jsonb_build_object(
    'id', u.id::text,
    'nome', 'Rafael Andrade',
    'email', u.email,
    'perfilId', 'perfil-admin',
    'ativo', true,
    'administradorGeral', true,
    'obraIds', '[]'::jsonb,
    'fornecedorId', null,
    'foto', null,
    'apagarFoto', false,
    'trocaSenhaObrigatoria', false,
    'bloqueado', false,
    'tentativasFalhas', 0,
    'bloqueioAte', null,
    'sessaoVersao', 0
  )
from auth.users u
where u.email = 'COLOQUE_SEU_EMAIL_AQUI'
on conflict (id) do nothing;

-- Deve mostrar 1 linha. Se mostrar 0, o e-mail não confere com o do Authentication.
select id, dados ->> 'nome' as nome, dados ->> 'email' as email from public.usuarios_app;
