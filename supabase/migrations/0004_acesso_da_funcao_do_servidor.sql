-- Correção do 0001: libera as tabelas para a função do servidor (chave secreta).
-- Quem rodou o 0001 antes desta correção executa este arquivo uma vez. Pode repetir sem problema.

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
