-- O encarregado deixa de ter "pedidos > ver" (que também abre empreitadas, despesas e pagamentos).
-- Para dar entrada nos pedidos e consultar notas e estoque, passam a valer "recebimento > ver" e "estoque > ver".
-- O estoque do encarregado passa a ser só consulta. Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

drop policy if exists pedidos_ler on public.pedidos_compra;
create policy pedidos_ler on public.pedidos_compra for select to authenticated
  using (((select public.perfil_permite('pedidos', 'ver')) or (select public.perfil_permite('recebimento', 'ver'))) and public.atua_na_obra(obra_id));

drop policy if exists recebimentos_ler on public.recebimentos_compra;
create policy recebimentos_ler on public.recebimentos_compra for select to authenticated
  using (((select public.perfil_permite('pedidos', 'ver')) or (select public.perfil_permite('recebimento', 'ver'))) and public.atua_na_obra(obra_id));

drop policy if exists saidas_ler on public.saidas_estoque;
create policy saidas_ler on public.saidas_estoque for select to authenticated
  using (((select public.perfil_permite('pedidos', 'ver')) or (select public.perfil_permite('estoque', 'ver'))) and public.atua_na_obra(obra_id));

update public.perfis
   set dados = jsonb_set(jsonb_set(dados, '{permissoes,pedidos,ver}', 'false'::jsonb, true), '{permissoes,estoque,lancar}', 'false'::jsonb, true)
 where dados ->> 'codigo' = 'encarregado';
