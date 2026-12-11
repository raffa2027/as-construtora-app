-- Materiais: qualquer um com "Lançar" em Pedidos cadastra material novo, mas só quem tem "Aprovar" em Pedidos
-- (o administrador geral, ou um perfil com essa permissão) corrige ou exclui um que já existe.
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

drop policy if exists materiais_alterar on public.materiais;
drop policy if exists materiais_apagar on public.materiais;
create policy materiais_alterar on public.materiais for update to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')))
  with check ((select public.perfil_permite('pedidos', 'aprovar')));
create policy materiais_apagar on public.materiais for delete to authenticated
  using ((select public.perfil_permite('pedidos', 'aprovar')));
