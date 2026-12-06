-- Correção do 0001: o gatilho barrava a criação do primeiro administrador pelo painel.
-- Quem rodou o 0001 antes desta correção executa este arquivo uma vez. Pode repetir sem problema.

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
    new.dados -> 'perfilId' is distinct from antigo -> 'perfilId'
    or new.dados -> 'obraIds' is distinct from antigo -> 'obraIds'
    or new.dados -> 'fornecedorId' is distinct from antigo -> 'fornecedorId'
    or new.dados -> 'email' is distinct from antigo -> 'email'
  ) then
    raise exception 'Sem permissão para alterar perfil, obras ou e-mail.';
  end if;
  if not (public.perfil_permite('usuarios', 'lancar') or public.perfil_permite('usuarios', 'aprovar')) and (
    new.dados -> 'ativo' is distinct from antigo -> 'ativo'
    or new.dados -> 'bloqueado' is distinct from antigo -> 'bloqueado'
    or new.dados -> 'sessaoVersao' is distinct from antigo -> 'sessaoVersao'
  ) then
    raise exception 'Sem permissão para ativar, inativar ou bloquear.';
  end if;
  return new;
end
$$;
