-- Despesas da obra, lançadas à mão. Quem vê pedidos consulta; quem lança pedidos (engenheiro) lança e acrescenta anexos;
-- só o administrador corrige, remove anexo, dispensa o comprovante e exclui.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.despesas (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);

alter table public.despesas enable row level security;
drop trigger if exists carimbar on public.despesas;
create trigger carimbar before insert or update on public.despesas for each row execute function public.carimbar();

create or replace function public.despesas_conferir() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.perfil_permite('pedidos', 'aprovar') then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if (new.dados - 'anexos' - 'atualizadoEm') is distinct from (old.dados - 'anexos' - 'atualizadoEm') then
      raise exception 'Só o administrador corrige uma despesa lançada. Você pode acrescentar anexos.';
    end if;
    if jsonb_array_length(coalesce(new.dados -> 'anexos', '[]'::jsonb)) < jsonb_array_length(coalesce(old.dados -> 'anexos', '[]'::jsonb)) then
      raise exception 'Só o administrador remove um anexo da despesa.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists despesas_conferir on public.despesas;
create trigger despesas_conferir before insert or update on public.despesas for each row execute function public.despesas_conferir();

drop policy if exists despesas_ler on public.despesas;
drop policy if exists despesas_criar on public.despesas;
drop policy if exists despesas_alterar on public.despesas;
drop policy if exists despesas_apagar on public.despesas;
create policy despesas_ler on public.despesas for select to authenticated
  using ((select public.perfil_permite('pedidos', 'ver')) and public.atua_na_obra(obra_id));
create policy despesas_criar on public.despesas for insert to authenticated
  with check ((select public.perfil_permite('pedidos', 'lancar')) and public.atua_na_obra(obra_id));
create policy despesas_alterar on public.despesas for update to authenticated
  using ((select public.perfil_permite('pedidos', 'lancar')) and public.atua_na_obra(obra_id))
  with check ((select public.perfil_permite('pedidos', 'lancar')) and public.atua_na_obra(obra_id));
create policy despesas_apagar on public.despesas for delete to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));

grant select, insert, update, delete on public.despesas to authenticated;
grant select, insert, update, delete on public.despesas to service_role;
