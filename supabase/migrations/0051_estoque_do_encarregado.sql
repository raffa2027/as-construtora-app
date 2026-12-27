-- Quem só tem o estoque (encarregado) passa a enxergar tudo o que forma o saldo: o material comprado
-- em despesa avulsa e o estoque inicial ou transferido de outra obra. Só leitura. Pode rodar de novo.

drop policy if exists despesas_ler_estoque on public.despesas;
create policy despesas_ler_estoque on public.despesas for select to authenticated
  using (
    jsonb_typeof(dados -> 'materiais') = 'array'
    and (select public.perfil_permite('estoque', 'ver'))
    and public.atua_na_obra(obra_id)
  );

drop policy if exists entradas_estoque_ler on public.entradas_estoque;
create policy entradas_estoque_ler on public.entradas_estoque for select to authenticated
  using (((select public.perfil_permite('pedidos', 'ver')) or (select public.perfil_permite('estoque', 'ver'))) and public.atua_na_obra(obra_id));
