-- Lista de materiais (da empresa toda) e pedidos de compra por obra.
-- Materiais: quem tem "Ver" em Pedidos lê; quem tem "Lançar" grava.
-- Pedidos: uma linha por revisão. Quem tem acesso à obra lê; quem lança ou aprova grava. Só quem aprova (administrador geral
-- ou perfil com "Aprovar" em Pedidos) aprova ou devolve, e pedido enviado ou aprovado não muda de valor.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

-- ---------------------------------------------------------------- materiais
create table if not exists public.materiais (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now()
);

alter table public.materiais enable row level security;
drop trigger if exists carimbar on public.materiais;
create trigger carimbar before insert or update on public.materiais for each row execute function public.carimbar();

drop policy if exists materiais_ler on public.materiais;
drop policy if exists materiais_criar on public.materiais;
drop policy if exists materiais_alterar on public.materiais;
drop policy if exists materiais_apagar on public.materiais;
create policy materiais_ler on public.materiais for select to authenticated
  using ((select public.perfil_permite('pedidos', 'ver')));
create policy materiais_criar on public.materiais for insert to authenticated
  with check ((select public.perfil_permite('pedidos', 'lancar')));
create policy materiais_alterar on public.materiais for update to authenticated
  using ((select public.perfil_permite('pedidos', 'lancar')))
  with check ((select public.perfil_permite('pedidos', 'lancar')));
create policy materiais_apagar on public.materiais for delete to authenticated
  using ((select public.perfil_permite('pedidos', 'lancar')));

grant select, insert, update, delete on public.materiais to authenticated;
grant select, insert, update, delete on public.materiais to service_role;

-- ---------------------------------------------------------------- pedidos de compra
create table if not exists public.pedidos_compra (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);

alter table public.pedidos_compra enable row level security;
drop trigger if exists carimbar on public.pedidos_compra;
create trigger carimbar before insert or update on public.pedidos_compra for each row execute function public.carimbar();

drop policy if exists pedidos_ler on public.pedidos_compra;
drop policy if exists pedidos_criar on public.pedidos_compra;
drop policy if exists pedidos_alterar on public.pedidos_compra;
drop policy if exists pedidos_apagar on public.pedidos_compra;
create policy pedidos_ler on public.pedidos_compra for select to authenticated
  using ((select public.perfil_permite('pedidos', 'ver')) and public.atua_na_obra(obra_id));
create policy pedidos_criar on public.pedidos_compra for insert to authenticated
  with check (((select public.perfil_permite('pedidos', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id));
create policy pedidos_alterar on public.pedidos_compra for update to authenticated
  using (((select public.perfil_permite('pedidos', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id))
  with check (((select public.perfil_permite('pedidos', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id));
create policy pedidos_apagar on public.pedidos_compra for delete to authenticated
  using (((select public.perfil_permite('pedidos', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id));

-- Regras que a política de linha não alcança, porque dependem do que está dentro do pedido.
create or replace function public.pedidos_conferir() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Sem login (painel ou servidor) ou com permissão de aprovar: sem restrição extra.
  if auth.uid() is null or public.perfil_permite('pedidos', 'aprovar') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.dados ->> 'situacao' not in ('em_elaboracao', 'devolvido') then
      raise exception 'Só dá para apagar um pedido que ainda não foi enviado.';
    end if;
    return old;
  end if;
  if new.dados ->> 'situacao' in ('aprovado', 'devolvido', 'substituido')
     and (tg_op = 'INSERT' or old.dados ->> 'situacao' is distinct from new.dados ->> 'situacao') then
    raise exception 'Só quem aprova pedidos pode aprovar ou devolver.';
  end if;
  if tg_op = 'UPDATE' and old.dados ->> 'situacao' in ('aguardando', 'aprovado', 'substituido')
     and (new.dados -> 'itens' is distinct from old.dados -> 'itens'
          or new.dados -> 'desconto' is distinct from old.dados -> 'desconto'
          or new.dados -> 'fornecedorId' is distinct from old.dados -> 'fornecedorId'
          or new.dados -> 'destino' is distinct from old.dados -> 'destino') then
    raise exception 'Este pedido está travado. Retire o envio ou abra uma revisão para alterá-lo.';
  end if;
  return new;
end;
$$;

drop trigger if exists conferir on public.pedidos_compra;
create trigger conferir before insert or update or delete on public.pedidos_compra for each row execute function public.pedidos_conferir();

grant select, insert, update, delete on public.pedidos_compra to authenticated;
grant select, insert, update, delete on public.pedidos_compra to service_role;
