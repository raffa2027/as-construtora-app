-- Orçamento por etapa: uma linha por revisão. Quem tem acesso ao orçamento da obra lê; quem lança ou aprova grava.
-- Só quem aprova (o administrador geral, ou um perfil com "Aprovar" em Orçamento) aprova ou devolve, e o aprovado não muda de valor.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.orcamentos (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);

alter table public.orcamentos enable row level security;
drop trigger if exists carimbar on public.orcamentos;
create trigger carimbar before insert or update on public.orcamentos for each row execute function public.carimbar();

drop policy if exists orcamentos_ler on public.orcamentos;
drop policy if exists orcamentos_criar on public.orcamentos;
drop policy if exists orcamentos_alterar on public.orcamentos;
drop policy if exists orcamentos_apagar on public.orcamentos;
create policy orcamentos_ler on public.orcamentos for select to authenticated
  using ((select public.perfil_permite('orcamento', 'ver')) and public.atua_na_obra(obra_id));
create policy orcamentos_criar on public.orcamentos for insert to authenticated
  with check (((select public.perfil_permite('orcamento', 'lancar')) or (select public.perfil_permite('orcamento', 'aprovar'))) and public.atua_na_obra(obra_id));
create policy orcamentos_alterar on public.orcamentos for update to authenticated
  using (((select public.perfil_permite('orcamento', 'lancar')) or (select public.perfil_permite('orcamento', 'aprovar'))) and public.atua_na_obra(obra_id))
  with check (((select public.perfil_permite('orcamento', 'lancar')) or (select public.perfil_permite('orcamento', 'aprovar'))) and public.atua_na_obra(obra_id));
create policy orcamentos_apagar on public.orcamentos for delete to authenticated
  using (((select public.perfil_permite('orcamento', 'lancar')) or (select public.perfil_permite('orcamento', 'aprovar'))) and public.atua_na_obra(obra_id));

-- Regras que a política de linha não alcança, porque dependem do que está dentro do orçamento.
create or replace function public.orcamentos_conferir() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Sem login (painel ou servidor) ou com permissão de aprovar: sem restrição extra.
  if auth.uid() is null or public.perfil_permite('orcamento', 'aprovar') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.dados ->> 'situacao' not in ('em_elaboracao', 'devolvido') then
      raise exception 'Só dá para apagar um orçamento que ainda não foi enviado.';
    end if;
    return old;
  end if;
  if new.dados ->> 'situacao' in ('aprovado', 'devolvido', 'substituido')
     and (tg_op = 'INSERT' or old.dados ->> 'situacao' is distinct from new.dados ->> 'situacao') then
    raise exception 'Só quem aprova orçamentos pode aprovar ou devolver.';
  end if;
  if tg_op = 'UPDATE' and old.dados ->> 'situacao' in ('aguardando', 'aprovado', 'substituido')
     and (new.dados -> 'itens' is distinct from old.dados -> 'itens' or new.dados -> 'empreitada' is distinct from old.dados -> 'empreitada') then
    raise exception 'Este orçamento está travado. Retire o envio ou abra uma revisão para alterá-lo.';
  end if;
  return new;
end;
$$;

drop trigger if exists conferir on public.orcamentos;
create trigger conferir before insert or update or delete on public.orcamentos for each row execute function public.orcamentos_conferir();

grant select, insert, update, delete on public.orcamentos to authenticated;
grant select, insert, update, delete on public.orcamentos to service_role;
