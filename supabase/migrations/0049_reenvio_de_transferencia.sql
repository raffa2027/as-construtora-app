-- Transferência de estoque: quem pediu pode responder e reenviar o pedido devolvido, ou cancelar o que ainda não foi aprovado.
-- Não deixa/Users/rafaelandrade/as-construtora-app/supabase/migrations/0049_reenvio_de_transferencia.sql aprovar o próprio pedido. Rode ANTES de abrir o app atualizado. Pode repetir sem problema.

drop policy if exists entradas_estoque_do_proprio on public.entradas_estoque;
create policy entradas_estoque_do_proprio on public.entradas_estoque for update to authenticated
  using (
    public.perfil_permite('pedidos', 'lancar') and public.atua_na_obra(obra_id)
    and dados ->> 'pedidoPorId' = (select auth.uid())::text and dados ->> 'situacao' in ('pendente', 'devolvida')
  )
  with check (
    public.perfil_permite('pedidos', 'lancar') and public.atua_na_obra(obra_id)
    and dados ->> 'pedidoPorId' = (select auth.uid())::text and dados ->> 'situacao' in ('pendente', 'cancelada')
  );
