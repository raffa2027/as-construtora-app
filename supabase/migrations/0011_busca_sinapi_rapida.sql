-- Deixa a busca por palavras na tabela SINAPI rápida (índice de trigramas). Rode depois da 0010. Pode repetir sem problema.

create extension if not exists pg_trgm with schema extensions;

create index if not exists sinapi_item_busca_trgm on public.sinapi_item using gin (busca extensions.gin_trgm_ops);
create index if not exists sinapi_item_mes_tipo_descricao on public.sinapi_item (mes, tipo, descricao);

analyze public.sinapi_item;
