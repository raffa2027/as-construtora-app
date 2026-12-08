-- Faz a regra de acesso da tabela SINAPI conferir a permissão uma vez por consulta, e não uma vez por linha.
-- Rode depois da 0011. Pode repetir sem problema.

drop policy if exists sinapi_referencia_ler on public.sinapi_referencia;
drop policy if exists sinapi_referencia_criar on public.sinapi_referencia;
drop policy if exists sinapi_referencia_alterar on public.sinapi_referencia;
drop policy if exists sinapi_referencia_apagar on public.sinapi_referencia;
create policy sinapi_referencia_ler on public.sinapi_referencia for select to authenticated using ((select public.perfil_permite('orcamento', 'ver')));
create policy sinapi_referencia_criar on public.sinapi_referencia for insert to authenticated with check ((select public.sou_admin()));
create policy sinapi_referencia_alterar on public.sinapi_referencia for update to authenticated using ((select public.sou_admin())) with check ((select public.sou_admin()));
create policy sinapi_referencia_apagar on public.sinapi_referencia for delete to authenticated using ((select public.sou_admin()));

drop policy if exists sinapi_item_ler on public.sinapi_item;
drop policy if exists sinapi_item_criar on public.sinapi_item;
drop policy if exists sinapi_item_alterar on public.sinapi_item;
drop policy if exists sinapi_item_apagar on public.sinapi_item;
create policy sinapi_item_ler on public.sinapi_item for select to authenticated using ((select public.perfil_permite('orcamento', 'ver')));
create policy sinapi_item_criar on public.sinapi_item for insert to authenticated with check ((select public.sou_admin()));
create policy sinapi_item_alterar on public.sinapi_item for update to authenticated using ((select public.sou_admin())) with check ((select public.sou_admin()));
create policy sinapi_item_apagar on public.sinapi_item for delete to authenticated using ((select public.sou_admin()));
