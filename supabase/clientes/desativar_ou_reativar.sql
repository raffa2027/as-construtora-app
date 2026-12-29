-- DESATIVAR OU REATIVAR UMA EMPRESA
-- Desativada, ninguém dela usa o aplicativo. Os dados continuam guardados.
-- Troque o e-mail (o do administrador da empresa) e, para reativar, troque false por true. Cole no SQL Editor e clique em Run.

do $$
declare
  v_email constant text := 'email@daempresa.com.br';
  v_ativo constant boolean := false;   -- false desativa; true reativa
  v_cliente text;
begin
  select cliente_id into v_cliente from public.usuarios_app where lower(dados ->> 'email') = lower(v_email) and dados ->> 'administradorGeral' = 'true';
  if v_cliente is null then raise exception 'Nenhuma empresa tem o administrador %.', v_email; end if;
  if v_cliente = 'cliente-1' then raise exception 'Este é o seu próprio cadastro: não se desativa.'; end if;
  update public.clientes set ativo = v_ativo where id = v_cliente;
end
$$;

select c.nome, u.dados ->> 'email' as email, case when c.ativo then 'Ativo' else 'Desativado' end as situacao
from public.clientes c
left join public.usuarios_app u on u.cliente_id = c.id and u.dados ->> 'administradorGeral' = 'true'
order by c.criado_em;
