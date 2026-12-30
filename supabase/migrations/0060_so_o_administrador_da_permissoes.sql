-- Quem cuida de usuários (sem ser administrador) não pode dar a si mesmo mais do que tem:
-- não usa o perfil de administrador, não troca o próprio perfil, não liga permissões em perfis,
-- não concede permissão extra e não tira uma restrição sua.
-- Pode rodar mais de uma vez.

create or replace function public.manda_nas_permissoes() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.sou_admin() or coalesce(public.perfil_codigo() = 'admin', false)
$$;

create or replace function public.proteger_perfil_do_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  antes text;
begin
  if auth.uid() is null or public.sou_admin() then return new; end if;
  select u.dados ->> 'perfilId' into antes from public.usuarios_app u where u.cliente_id = public.cliente_atual() and u.id = new.id;
  if new.dados ->> 'perfilId' is not distinct from antes then return new; end if;
  if new.id = public.eu() then
    raise exception 'Só o administrador muda o seu perfil.';
  end if;
  if exists (
    select 1 from public.perfis p
    where p.cliente_id = public.cliente_atual() and p.id = new.dados ->> 'perfilId'
      and (p.dados ->> 'codigo' = 'admin' or p.dados ->> 'acessoTotal' = 'true')
  ) then
    raise exception 'Só o administrador geral cria outro administrador.';
  end if;
  return new;
end
$$;

drop trigger if exists proteger_perfil_do_usuario on public.usuarios_app;
create trigger proteger_perfil_do_usuario before insert or update on public.usuarios_app
  for each row execute function public.proteger_perfil_do_usuario();

-- As permissões ligadas de um perfil, uma por linha.
create or replace function public.permissoes_ligadas(dados jsonb) returns setof text
language sql immutable set search_path = '' as $$
  select m.key || ':' || a.key
  from jsonb_each(coalesce(dados -> 'permissoes', '{}'::jsonb)) m, jsonb_each_text(m.value) a
  where a.value = 'true'
$$;

create or replace function public.proteger_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  antes jsonb;
begin
  if auth.uid() is null or public.manda_nas_permissoes() then return new; end if;
  select p.dados into antes from public.perfis p where p.cliente_id = public.cliente_atual() and p.id = new.id;
  antes := coalesce(antes, '{}'::jsonb);
  if exists (select public.permissoes_ligadas(new.dados) except select public.permissoes_ligadas(antes))
    or (new.dados ->> 'acessoTotal' = 'true' and antes ->> 'acessoTotal' is distinct from 'true')
    or (new.dados ->> 'codigo' is not null and new.dados ->> 'codigo' is distinct from antes ->> 'codigo')
  then
    raise exception 'Só o administrador liga permissões em um perfil.';
  end if;
  return new;
end
$$;

drop trigger if exists proteger_perfil on public.perfis;
create trigger proteger_perfil before insert or update on public.perfis
  for each row execute function public.proteger_perfil();

create or replace function public.proteger_extra() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.manda_nas_permissoes() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'DELETE' then
    if old.dados ->> 'efeito' = 'revogar' and old.dados ->> 'usuarioId' = public.eu() then
      raise exception 'Só o administrador tira uma restrição sua.';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and new.dados = old.dados then return new; end if;
  if new.dados ->> 'efeito' = 'conceder' or (tg_op = 'UPDATE' and old.dados ->> 'usuarioId' = public.eu()) then
    raise exception 'Só o administrador concede permissão extra.';
  end if;
  return new;
end
$$;

drop trigger if exists proteger_extra on public.overrides_permissao;
create trigger proteger_extra before insert or update or delete on public.overrides_permissao
  for each row execute function public.proteger_extra();
