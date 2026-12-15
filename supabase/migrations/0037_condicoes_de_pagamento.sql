-- Condições de pagamento ao fornecedor e o combinado de pagamento de cada pedido de compra.
-- Condições: cadastro da empresa; todos que entram leem, só o administrador geral cria, altera e apaga. Traz três condições iniciais.
-- Combinado do pedido: segue a regra dos pagamentos de compra (quem vê pedidos lê; só quem aprova grava).
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.condicoes_pagamento (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
alter table public.condicoes_pagamento enable row level security;
drop trigger if exists carimbar on public.condicoes_pagamento;
create trigger carimbar before insert or update on public.condicoes_pagamento for each row execute function public.carimbar();
drop policy if exists cond_pag_ler on public.condicoes_pagamento;
drop policy if exists cond_pag_criar on public.condicoes_pagamento;
drop policy if exists cond_pag_alterar on public.condicoes_pagamento;
drop policy if exists cond_pag_apagar on public.condicoes_pagamento;
create policy cond_pag_ler on public.condicoes_pagamento for select to authenticated using (public.eu() is not null);
create policy cond_pag_criar on public.condicoes_pagamento for insert to authenticated with check (public.sou_admin());
create policy cond_pag_alterar on public.condicoes_pagamento for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy cond_pag_apagar on public.condicoes_pagamento for delete to authenticated using (public.sou_admin());
grant select, insert, update, delete on public.condicoes_pagamento to authenticated;
grant select, insert, update, delete on public.condicoes_pagamento to service_role;

insert into public.condicoes_pagamento (id, dados) values
  ('cp-a-vista', '{"id": "cp-a-vista", "nome": "À vista", "parcelas": [{"tipo": "aprovacao", "dias": 0}]}'::jsonb),
  ('cp-contra-entrega', '{"id": "cp-contra-entrega", "nome": "Contra a entrega", "parcelas": [{"tipo": "entrega", "dias": 0}]}'::jsonb),
  ('cp-sinal-entrega', '{"id": "cp-sinal-entrega", "nome": "Sinal + contra a entrega", "parcelas": [{"tipo": "aprovacao", "dias": 0}, {"tipo": "entrega", "dias": 0}]}'::jsonb)
on conflict (id) do nothing;

create table if not exists public.planos_pagamento_compra (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now(),
  obra_id text generated always as (dados ->> 'obraId') stored
);
alter table public.planos_pagamento_compra enable row level security;
drop trigger if exists carimbar on public.planos_pagamento_compra;
create trigger carimbar before insert or update on public.planos_pagamento_compra for each row execute function public.carimbar();
drop policy if exists plano_compra_ler on public.planos_pagamento_compra;
drop policy if exists plano_compra_criar on public.planos_pagamento_compra;
drop policy if exists plano_compra_alterar on public.planos_pagamento_compra;
drop policy if exists plano_compra_apagar on public.planos_pagamento_compra;
create policy plano_compra_ler on public.planos_pagamento_compra for select to authenticated
  using ((select public.perfil_permite('pedidos', 'ver')) and public.atua_na_obra(obra_id));
create policy plano_compra_criar on public.planos_pagamento_compra for insert to authenticated
  with check ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));
create policy plano_compra_alterar on public.planos_pagamento_compra for update to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id))
  with check ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));
create policy plano_compra_apagar on public.planos_pagamento_compra for delete to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')) and public.atua_na_obra(obra_id));
grant select, insert, update, delete on public.planos_pagamento_compra to authenticated;
grant select, insert, update, delete on public.planos_pagamento_compra to service_role;
