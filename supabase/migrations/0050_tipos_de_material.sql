-- Tipos de material (cimento, areia, aço…), para o relatório de materiais por tipo. O tipo fica no cadastro de cada material.
-- Quem lança ou aprova pedidos cadastra um tipo novo; só quem aprova (administrador) renomeia ou exclui.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

create table if not exists public.tipos_material (
  id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now()
);

alter table public.tipos_material enable row level security;
drop trigger if exists carimbar on public.tipos_material;
create trigger carimbar before insert or update on public.tipos_material for each row execute function public.carimbar();

drop policy if exists tipos_material_ler on public.tipos_material;
drop policy if exists tipos_material_criar on public.tipos_material;
drop policy if exists tipos_material_alterar on public.tipos_material;
drop policy if exists tipos_material_apagar on public.tipos_material;
create policy tipos_material_ler on public.tipos_material for select to authenticated
  using ((select public.perfil_permite('pedidos', 'ver')));
create policy tipos_material_criar on public.tipos_material for insert to authenticated
  with check ((select public.perfil_permite('pedidos', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar')));
create policy tipos_material_alterar on public.tipos_material for update to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')))
  with check ((select public.perfil_permite('pedidos', 'aprovar')));
create policy tipos_material_apagar on public.tipos_material for delete to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')));

grant select, insert, update, delete on public.tipos_material to authenticated;
grant select, insert, update, delete on public.tipos_material to service_role;

-- Lista inicial. O administrador ajusta na tela "Tipos de material".
insert into public.tipos_material (id, dados)
select id, jsonb_build_object('id', id, 'nome', nome)
from (values
  ('tm-aco', 'Aço'), ('tm-areia', 'Areia'), ('tm-argamassa', 'Argamassa'), ('tm-bloco-ceramico', 'Bloco cerâmico'),
  ('tm-bloco-estrutural', 'Bloco estrutural'), ('tm-brita', 'Brita'), ('tm-cimento', 'Cimento'), ('tm-eletrica', 'Elétrica'),
  ('tm-estrutura-metalica', 'Estrutura metálica'), ('tm-hidraulica', 'Hidráulica'), ('tm-loucas-e-metais', 'Louças e metais'),
  ('tm-madeira', 'Madeira'), ('tm-pintura', 'Pintura'), ('tm-revestimento', 'Revestimento'), ('tm-telhas', 'Telhas'), ('tm-outros', 'Outros')
) as inicial(id, nome)
on conflict (id) do nothing;
