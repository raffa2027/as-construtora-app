-- O perfil Engenheiro passa a poder concluir as obras em que atua (o app exige todas as etapas em 100%).
-- Altera só o perfil de sistema "engenheiro". Pode repetir sem problema.

update public.perfis
set dados = jsonb_set(dados, '{permissoes,obra_concluida}', '{"ver": true, "lancar": false, "aprovar": true, "excluir": false}'::jsonb, true)
where dados ->> 'codigo' = 'engenheiro';
