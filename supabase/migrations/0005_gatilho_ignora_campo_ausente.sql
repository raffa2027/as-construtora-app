-- Correção: campo ausente e campo nulo contam como iguais no gatilho de proteção de usuário.
-- Sem isso, quem não gerencia usuários (ex.: engenheiro trocando a própria senha) era barrado
-- quando o app gravava `null` num campo que o banco ainda não tinha. Pode repetir sem problema.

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
