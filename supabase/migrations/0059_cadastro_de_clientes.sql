-- Fase 5: cadastrar e desativar clientes, só por aqui no Supabase (comandos em supabase/clientes).
-- Cole tudo no SQL Editor e clique em Run. Pode repetir. Não mexe nos dados que já existem.

-- Cliente desativado continua com os dados guardados, mas ninguém dele enxerga nem grava nada.
alter table public.clientes add column if not exists ativo boolean not null default true;

create or replace function public.cliente_atual() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then (select min(c.id) from public.clientes c having count(*) = 1)
    else (select u.cliente_id from public.usuarios_app u join public.clientes c on c.id = u.cliente_id
          where u.auth_id = auth.uid() and c.ativo)
  end
$$;

-- Cliente novo: o cadastro, o administrador dele e as listas de fábrica. Nada é copiado de outro cliente.
-- O app não alcança: só o SQL Editor e a chave secreta. Perfis, funções e etapas o app cria no primeiro acesso.
create or replace function public.criar_cliente(p_id text, p_nome text, p_usuario uuid, p_email text, p_nome_admin text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.clientes (id, nome) values (p_id, p_nome);

  insert into public.usuarios_app (id, auth_id, dados, cliente_id)
  values (p_usuario::text, p_usuario, jsonb_build_object(
    'id', p_usuario::text, 'nome', p_nome_admin, 'email', p_email, 'perfilId', 'perfil-admin', 'ativo', true,
    'administradorGeral', true, 'obraIds', '[]'::jsonb, 'fornecedorId', null, 'foto', null, 'apagarFoto', false,
    'trocaSenhaObrigatoria', true, 'bloqueado', false, 'tentativasFalhas', 0, 'bloqueioAte', null, 'sessaoVersao', 0
  ), p_id);

  insert into public.configuracao (id, dados, cliente_id)
  values ('app', jsonb_build_object('aparencia', jsonb_build_object('tema', 'preto', 'nomeEmpresa', left(p_nome, 60))), p_id);

  insert into public.grupos_despesa (id, dados, cliente_id)
  select id, dados, p_id from (values
  ('gd-terreno', '{"id": "gd-terreno", "nome": "Terreno", "uso": "obra"}'::jsonb),
  ('gd-cartoriais', '{"id": "gd-cartoriais", "nome": "Despesas cartoriais", "uso": "obra"}'::jsonb),
  ('gd-arq-eng', '{"id": "gd-arq-eng", "nome": "Arquitetura e Engenharia", "uso": "obra"}'::jsonb),
  ('gd-concessionarias', '{"id": "gd-concessionarias", "nome": "Concessionárias", "uso": "obra"}'::jsonb),
  ('gd-taxas-obra', '{"id": "gd-taxas-obra", "nome": "Taxas de obra", "uso": "obra"}'::jsonb),
  ('gd-materiais', '{"id": "gd-materiais", "nome": "Compra de materiais", "uso": "obra"}'::jsonb),
  ('gd-mao-de-obra', '{"id": "gd-mao-de-obra", "nome": "Mão de obra", "uso": "obra"}'::jsonb),
  ('gd-vendas', '{"id": "gd-vendas", "nome": "Custos de vendas", "uso": "obra"}'::jsonb),
  ('gd-empresa', '{"id": "gd-empresa", "nome": "Administrativo da empresa", "uso": "empresa"}'::jsonb)
  ) as fabrica(id, dados);

  insert into public.categorias_despesa (id, dados, cliente_id)
  select id, dados, p_id from (values
  ('cat-compra-do-terreno', '{"id": "cat-compra-do-terreno", "grupoId": "gd-terreno", "nome": "Compra do terreno"}'::jsonb),
  ('cat-itbi', '{"id": "cat-itbi", "grupoId": "gd-terreno", "nome": "ITBI"}'::jsonb),
  ('cat-escritura-e-registro', '{"id": "cat-escritura-e-registro", "grupoId": "gd-terreno", "nome": "Escritura e registro"}'::jsonb),
  ('cat-corretagem-da-compra', '{"id": "cat-corretagem-da-compra", "grupoId": "gd-terreno", "nome": "Corretagem da compra"}'::jsonb),
  ('cat-regularizacao-e-demarcacao', '{"id": "cat-regularizacao-e-demarcacao", "grupoId": "gd-terreno", "nome": "Regularização e demarcação"}'::jsonb),
  ('cat-escritura', '{"id": "cat-escritura", "grupoId": "gd-cartoriais", "nome": "Escritura"}'::jsonb),
  ('cat-registro-de-imoveis', '{"id": "cat-registro-de-imoveis", "grupoId": "gd-cartoriais", "nome": "Registro de imóveis"}'::jsonb),
  ('cat-averbacao', '{"id": "cat-averbacao", "grupoId": "gd-cartoriais", "nome": "Averbação"}'::jsonb),
  ('cat-certidões', '{"id": "cat-certidões", "grupoId": "gd-cartoriais", "nome": "Certidões"}'::jsonb),
  ('cat-autenticacões-e-reconhecimento-de-firma', '{"id": "cat-autenticacões-e-reconhecimento-de-firma", "grupoId": "gd-cartoriais", "nome": "Autenticações e reconhecimento de firma"}'::jsonb),
  ('cat-projeto-arquitetonico', '{"id": "cat-projeto-arquitetonico", "grupoId": "gd-arq-eng", "nome": "Projeto arquitetônico"}'::jsonb),
  ('cat-projeto-estrutural', '{"id": "cat-projeto-estrutural", "grupoId": "gd-arq-eng", "nome": "Projeto estrutural"}'::jsonb),
  ('cat-projetos-complementares', '{"id": "cat-projetos-complementares", "grupoId": "gd-arq-eng", "nome": "Projetos complementares"}'::jsonb),
  ('cat-art-rrt', '{"id": "cat-art-rrt", "grupoId": "gd-arq-eng", "nome": "ART/RRT"}'::jsonb),
  ('cat-topografia-e-sondagem', '{"id": "cat-topografia-e-sondagem", "grupoId": "gd-arq-eng", "nome": "Topografia e sondagem"}'::jsonb),
  ('cat-agua', '{"id": "cat-agua", "grupoId": "gd-concessionarias", "nome": "Água"}'::jsonb),
  ('cat-luz', '{"id": "cat-luz", "grupoId": "gd-concessionarias", "nome": "Luz"}'::jsonb),
  ('cat-ligacao-provisoria-de-agua-e-energia', '{"id": "cat-ligacao-provisoria-de-agua-e-energia", "grupoId": "gd-concessionarias", "nome": "Ligação provisória de água e energia"}'::jsonb),
  ('cat-internet-e-telefone', '{"id": "cat-internet-e-telefone", "grupoId": "gd-concessionarias", "nome": "Internet e telefone"}'::jsonb),
  ('cat-alvara-de-construcao', '{"id": "cat-alvara-de-construcao", "grupoId": "gd-taxas-obra", "nome": "Alvará de construção"}'::jsonb),
  ('cat-habite-se', '{"id": "cat-habite-se", "grupoId": "gd-taxas-obra", "nome": "Habite-se"}'::jsonb),
  ('cat-taxas-municipais', '{"id": "cat-taxas-municipais", "grupoId": "gd-taxas-obra", "nome": "Taxas municipais"}'::jsonb),
  ('cat-taxas-diversas', '{"id": "cat-taxas-diversas", "grupoId": "gd-taxas-obra", "nome": "Taxas diversas"}'::jsonb),
  ('cat-pedidos-de-compra', '{"id": "cat-pedidos-de-compra", "grupoId": "gd-materiais", "nome": "Pedidos de compra", "automatica": true}'::jsonb),
  ('cat-material-avulso', '{"id": "cat-material-avulso", "grupoId": "gd-materiais", "nome": "Material avulso"}'::jsonb),
  ('cat-empreitadas', '{"id": "cat-empreitadas", "grupoId": "gd-mao-de-obra", "nome": "Empreitadas", "automatica": true}'::jsonb),
  ('cat-equipe-tecnica--engenheiro', '{"id": "cat-equipe-tecnica--engenheiro", "grupoId": "gd-mao-de-obra", "nome": "Equipe técnica: Engenheiro", "automatica": true}'::jsonb),
  ('cat-equipe-tecnica--encarregado', '{"id": "cat-equipe-tecnica--encarregado", "grupoId": "gd-mao-de-obra", "nome": "Equipe técnica: Encarregado", "automatica": true}'::jsonb),
  ('cat-gratificacões', '{"id": "cat-gratificacões", "grupoId": "gd-mao-de-obra", "nome": "Gratificações", "automatica": true}'::jsonb),
  ('cat-diaristas-e-servicos-avulsos', '{"id": "cat-diaristas-e-servicos-avulsos", "grupoId": "gd-mao-de-obra", "nome": "Diaristas e serviços avulsos"}'::jsonb),
  ('cat-corretagem', '{"id": "cat-corretagem", "grupoId": "gd-vendas", "nome": "Corretagem"}'::jsonb),
  ('cat-comissões', '{"id": "cat-comissões", "grupoId": "gd-vendas", "nome": "Comissões"}'::jsonb),
  ('cat-publicidade', '{"id": "cat-publicidade", "grupoId": "gd-vendas", "nome": "Publicidade"}'::jsonb),
  ('cat-estande-e-decorado', '{"id": "cat-estande-e-decorado", "grupoId": "gd-vendas", "nome": "Estande e decorado"}'::jsonb),
  ('cat-contabilidade', '{"id": "cat-contabilidade", "grupoId": "gd-empresa", "nome": "Contabilidade"}'::jsonb),
  ('cat-taxas-e-documentos-da-empresa', '{"id": "cat-taxas-e-documentos-da-empresa", "grupoId": "gd-empresa", "nome": "Taxas e documentos da empresa"}'::jsonb),
  ('cat-outros', '{"id": "cat-outros", "grupoId": "gd-empresa", "nome": "Outros"}'::jsonb)
  ) as fabrica(id, dados);

  insert into public.condicoes_pagamento (id, dados, cliente_id)
  select id, dados, p_id from (values
  ('cp-a-vista', '{"id": "cp-a-vista", "nome": "À vista", "parcelas": [{"tipo": "aprovacao", "dias": 0}]}'::jsonb),
  ('cp-contra-entrega', '{"id": "cp-contra-entrega", "nome": "Contra a entrega", "parcelas": [{"tipo": "entrega", "dias": 0}]}'::jsonb),
  ('cp-sinal-entrega', '{"id": "cp-sinal-entrega", "nome": "Sinal + contra a entrega", "parcelas": [{"tipo": "aprovacao", "dias": 0}, {"tipo": "entrega", "dias": 0}]}'::jsonb)
  ) as fabrica(id, dados);

  insert into public.tipos_material (id, dados, cliente_id)
  select id, jsonb_build_object('id', id, 'nome', nome), p_id from (values
  ('tm-aco', 'Aço'), ('tm-areia', 'Areia'), ('tm-argamassa', 'Argamassa'), ('tm-bloco-ceramico', 'Bloco cerâmico'),
  ('tm-bloco-estrutural', 'Bloco estrutural'), ('tm-brita', 'Brita'), ('tm-cimento', 'Cimento'), ('tm-eletrica', 'Elétrica'),
  ('tm-estrutura-metalica', 'Estrutura metálica'), ('tm-hidraulica', 'Hidráulica'), ('tm-loucas-e-metais', 'Louças e metais'),
  ('tm-madeira', 'Madeira'), ('tm-pintura', 'Pintura'), ('tm-revestimento', 'Revestimento'), ('tm-telhas', 'Telhas'), ('tm-outros', 'Outros')
  ) as fabrica(id, nome);
end
$$;
revoke all on function public.criar_cliente(text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.criar_cliente(text, text, uuid, text, text) to service_role;

-- O resultado deve ser: clientes_ativos = 1 (ou mais, se você já cadastrou algum).
select count(*) filter (where ativo) as clientes_ativos from public.clientes;
