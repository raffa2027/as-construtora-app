-- Recebimento passa a ter permissão própria: quem tem "recebimento > lançar" dá entrada no material de um pedido, sem poder criar nem editar pedido.
-- O perfil Encarregado passa a ver os pedidos (só consulta). Quem aprova pedidos continua podendo tudo.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

drop policy if exists recebimentos_criar on public.recebimentos_compra;
drop policy if exists recebimentos_alterar on public.recebimentos_compra;
create policy recebimentos_criar on public.recebimentos_compra for insert to authenticated
  with check (((select public.perfil_permite('recebimento', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id));
create policy recebimentos_alterar on public.recebimentos_compra for update to authenticated
  using (((select public.perfil_permite('recebimento', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id))
  with check (((select public.perfil_permite('recebimento', 'lancar')) or (select public.perfil_permite('pedidos', 'aprovar'))) and public.atua_na_obra(obra_id));

update public.perfis
   set dados = jsonb_set(dados, '{permissoes,pedidos,ver}', 'true'::jsonb, true)
 where dados ->> 'codigo' = 'encarregado';
