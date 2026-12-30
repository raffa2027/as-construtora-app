-- Listas da planilha "Cadastros para cliente novo": modelo de etapas, atividades, funções, tipos e custos de venda.
-- Vale para cliente novo e para a A&S Construtora (cliente-9a0e8f2d). A base de testes (cliente-1) não muda.
-- Cole tudo no SQL Editor e clique em Run. Pode repetir.

-- Cópia do modelo de etapas que for substituído. O app não alcança esta tabela.
create table if not exists public.copia_antes_das_listas (cliente_id text not null, id text not null, dados jsonb not null, copiado_em timestamptz not null default now());
alter table public.copia_antes_das_listas enable row level security;
revoke all on public.copia_antes_das_listas from anon, authenticated;

-- Troca o modelo de etapas pelo da planilha e acrescenta, nas outras listas, só o que falta (pelo nome).
create or replace function public.listas_do_cliente(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.copia_antes_das_listas (cliente_id, id, dados)
  select m.cliente_id, m.id, m.dados from public.modelo_etapas m where m.cliente_id = p_id;
  delete from public.modelo_etapas where cliente_id = p_id;

  insert into public.modelo_etapas (id, dados, cliente_id)
  select f.dados->>'id', f.dados, p_id from (values
  ('{"id": "modelo-servicos-preliminares", "nome": "Serviços preliminares", "ordem": 1, "peso": 2.5, "subetapas": ["Canteiro", "Limpeza do terreno", "Locação e gabarito"]}'::jsonb),
  ('{"id": "modelo-fundacao", "nome": "Fundação", "ordem": 2, "peso": 10.0, "subetapas": ["Escavação", "Armação", "Forma", "Concretagem", "Impermeabilização", "Aterro e compactação"]}'::jsonb),
  ('{"id": "modelo-estrutura", "nome": "Estrutura", "ordem": 3, "peso": 25.0, "subetapas": ["Bloco estrutural", "Armação", "Forma e escoramento", "Concretagem", "Lajes e escada"]}'::jsonb),
  ('{"id": "modelo-alvenaria", "nome": "Alvenaria", "ordem": 4, "peso": 2.5, "subetapas": ["Vedação"]}'::jsonb),
  ('{"id": "modelo-cobertura", "nome": "Cobertura", "ordem": 5, "peso": 4.5, "subetapas": ["Estrutura", "Telhado", "Calhas, rufos e pingadeira"]}'::jsonb),
  ('{"id": "modelo-instalacoes-hidrossanitarias", "nome": "Instalações Hidrossanitárias", "ordem": 6, "peso": 6.0, "subetapas": ["Fossa e sumidouro", "Rede de água fria", "Rede de esgoto", "Reservatórios", "Caixas e ralos"]}'::jsonb),
  ('{"id": "modelo-instalacoes-eletricas", "nome": "Instalações Elétricas", "ordem": 7, "peso": 6.5, "subetapas": ["Eletrodutos, caixas e quadros", "Aterramento", "Cabos", "Disjuntores e proteção", "Interfone, antena e rede", "Tomadas e interruptores", "Iluminação e sensores"]}'::jsonb),
  ('{"id": "modelo-marmores-e-granitos", "nome": "Mármores e granitos", "ordem": 8, "peso": 3.2, "subetapas": ["Peitoris", "Soleiras", "Bancadas e Lavatórios"]}'::jsonb),
  ('{"id": "modelo-revestimento-interno", "nome": "Revestimento interno", "ordem": 9, "peso": 8.0, "subetapas": ["Chapisco e reboco", "Gesso", "Cerâmica de parede"]}'::jsonb),
  ('{"id": "modelo-pisos", "nome": "Pisos", "ordem": 10, "peso": 9.0, "subetapas": ["Contrapiso e base", "Impermeabilização", "Cerâmica de pisos"]}'::jsonb),
  ('{"id": "modelo-revestimento-externo", "nome": "Revestimento Externo", "ordem": 11, "peso": 2.0, "subetapas": ["Reboco", "Impermeabilização", "Textura"]}'::jsonb),
  ('{"id": "modelo-esquadrias-vidros-e-ferragens", "nome": "Esquadrias, vidros e ferragens", "ordem": 12, "peso": 11.5, "subetapas": ["Janelas", "Porta de vidro", "Porta de madeira", "Corrimão, alçapão e guarda corpo"]}'::jsonb),
  ('{"id": "modelo-pintura", "nome": "Pintura", "ordem": 13, "peso": 3.0, "subetapas": ["Massa e preparação", "Pintura parede interna", "Pintura de teto", "Esmalte e demarcações"]}'::jsonb),
  ('{"id": "modelo-loucas-metais-e-equipamentos", "nome": "Louças, metais e equipamentos", "ordem": 14, "peso": 3.0, "subetapas": ["Registro e acabamentos", "Louças", "Torneiras, válvulas e sifões", "Chuveiros e exaustores"]}'::jsonb),
  ('{"id": "modelo-areas-externas-e-comuns", "nome": "Áreas externas e comuns", "ordem": 15, "peso": 2.5, "subetapas": ["Ligações definitivas", "Portão de entrada", "Sinalização", "Caixa de correio"]}'::jsonb),
  ('{"id": "modelo-limpeza-da-obra", "nome": "Limpeza da obra", "ordem": 16, "peso": 0.8, "subetapas": []}'::jsonb)
  ) as f(dados);

  insert into public.atividades_empreitada (id, dados, cliente_id)
  select f.dados->>'id', f.dados, p_id from (values
  ('{"id": "atividade-limpeza-do-terreno", "nome": "Limpeza do terreno"}'::jsonb),
  ('{"id": "atividade-locacao-da-obra", "nome": "Locação da obra"}'::jsonb),
  ('{"id": "atividade-escavacao", "nome": "Escavação"}'::jsonb),
  ('{"id": "atividade-aterro", "nome": "Aterro"}'::jsonb),
  ('{"id": "atividade-carpintaria", "nome": "Carpintaria"}'::jsonb),
  ('{"id": "atividade-bloqueiro", "nome": "Bloqueiro"}'::jsonb),
  ('{"id": "atividade-armacao", "nome": "Armação"}'::jsonb),
  ('{"id": "atividade-pedreiro", "nome": "Pedreiro"}'::jsonb),
  ('{"id": "atividade-instalacoes-hidraulicas", "nome": "Instalações hidráulicas"}'::jsonb),
  ('{"id": "atividade-instalacoes-eletricas", "nome": "Instalações Elétricas"}'::jsonb),
  ('{"id": "atividade-serralheiro", "nome": "Serralheiro"}'::jsonb),
  ('{"id": "atividade-ladrilheiro", "nome": "Ladrilheiro"}'::jsonb),
  ('{"id": "atividade-pintura", "nome": "Pintura"}'::jsonb),
  ('{"id": "atividade-marmoraria", "nome": "Marmoraria"}'::jsonb),
  ('{"id": "atividade-vidracaria", "nome": "Vidraçaria"}'::jsonb),
  ('{"id": "atividade-marcenaria", "nome": "Marcenaria"}'::jsonb),
  ('{"id": "atividade-gesseiro", "nome": "Gesseiro"}'::jsonb),
  ('{"id": "atividade-limpeza-final", "nome": "Limpeza final"}'::jsonb)
  ) as f(dados)
  where not exists (select 1 from public.atividades_empreitada t where t.cliente_id = p_id and lower(t.dados->>'nome') = lower(f.dados->>'nome'))
  on conflict do nothing;

  insert into public.funcoes_equipe (id, dados, cliente_id)
  select f.dados->>'id', f.dados, p_id from (values
  ('{"id": "funcao-mestre-de-obras", "nome": "Mestre de obras", "ativa": true}'::jsonb),
  ('{"id": "funcao-encarregado", "nome": "Encarregado", "ativa": true}'::jsonb),
  ('{"id": "funcao-pedreiro", "nome": "Pedreiro", "ativa": true}'::jsonb),
  ('{"id": "funcao-servente", "nome": "Servente", "ativa": true}'::jsonb),
  ('{"id": "funcao-carpinteiro", "nome": "Carpinteiro", "ativa": true}'::jsonb),
  ('{"id": "funcao-armador", "nome": "Armador", "ativa": true}'::jsonb),
  ('{"id": "funcao-eletricista", "nome": "Eletricista", "ativa": true}'::jsonb),
  ('{"id": "funcao-encanador", "nome": "Encanador", "ativa": true}'::jsonb),
  ('{"id": "funcao-pintor", "nome": "Pintor", "ativa": true}'::jsonb),
  ('{"id": "funcao-gesseiro", "nome": "Gesseiro", "ativa": true}'::jsonb),
  ('{"id": "funcao-azulejista", "nome": "Azulejista", "ativa": true}'::jsonb),
  ('{"id": "funcao-serralheiro", "nome": "Serralheiro", "ativa": true}'::jsonb),
  ('{"id": "funcao-operador-de-maquina", "nome": "Operador de máquina", "ativa": true}'::jsonb)
  ) as f(dados)
  where not exists (select 1 from public.funcoes_equipe t where t.cliente_id = p_id and lower(t.dados->>'nome') = lower(f.dados->>'nome'))
  on conflict do nothing;

  insert into public.tipos_material (id, dados, cliente_id)
  select f.dados->>'id', f.dados, p_id from (values
  ('{"id": "tm-aco", "nome": "Aço"}'::jsonb),
  ('{"id": "tm-areia", "nome": "Areia"}'::jsonb),
  ('{"id": "tm-argamassa", "nome": "Argamassa"}'::jsonb),
  ('{"id": "tm-bloco-ceramico", "nome": "Bloco cerâmico"}'::jsonb),
  ('{"id": "tm-bloco-estrutural", "nome": "Bloco estrutural"}'::jsonb),
  ('{"id": "tm-brita", "nome": "Brita"}'::jsonb),
  ('{"id": "tm-cimento", "nome": "Cimento"}'::jsonb),
  ('{"id": "tm-eletrica", "nome": "Elétrica"}'::jsonb),
  ('{"id": "tm-estrutura-metalica", "nome": "Estrutura metálica"}'::jsonb),
  ('{"id": "tm-hidraulica", "nome": "Hidráulica"}'::jsonb),
  ('{"id": "tm-loucas-e-metais", "nome": "Louças e metais"}'::jsonb),
  ('{"id": "tm-madeira", "nome": "Madeira"}'::jsonb),
  ('{"id": "tm-pintura", "nome": "Pintura"}'::jsonb),
  ('{"id": "tm-revestimento", "nome": "Revestimento"}'::jsonb),
  ('{"id": "tm-telhas", "nome": "Telhas"}'::jsonb),
  ('{"id": "tm-janelas", "nome": "Janelas"}'::jsonb),
  ('{"id": "tm-outros", "nome": "Outros"}'::jsonb)
  ) as f(dados)
  where not exists (select 1 from public.tipos_material t where t.cliente_id = p_id and lower(t.dados->>'nome') = lower(f.dados->>'nome'))
  on conflict do nothing;

  insert into public.categorias_despesa (id, dados, cliente_id)
  select f.dados->>'id', f.dados, p_id from (values
  ('{"id": "cat-corretagem", "grupoId": "gd-vendas", "nome": "Corretagem"}'::jsonb),
  ('{"id": "cat-comissoes", "grupoId": "gd-vendas", "nome": "Comissões"}'::jsonb),
  ('{"id": "cat-publicidade", "grupoId": "gd-vendas", "nome": "Publicidade"}'::jsonb),
  ('{"id": "cat-estande-e-decorado", "grupoId": "gd-vendas", "nome": "Estande e decorado"}'::jsonb),
  ('{"id": "cat-itbi-da-venda", "grupoId": "gd-vendas", "nome": "ITBI da venda"}'::jsonb),
  ('{"id": "cat-cartorio-da-venda", "grupoId": "gd-vendas", "nome": "Cartório da venda"}'::jsonb),
  ('{"id": "cat-vistoria-e-laudo-da-caixa", "grupoId": "gd-vendas", "nome": "Vistoria e laudo da Caixa"}'::jsonb),
  ('{"id": "cat-produto-da-caixa", "grupoId": "gd-vendas", "nome": "Produto da Caixa"}'::jsonb),
  ('{"id": "cat-seguro-da-caixa", "grupoId": "gd-vendas", "nome": "Seguro da Caixa"}'::jsonb),
  ('{"id": "cat-outras-taxas-da-caixa", "grupoId": "gd-vendas", "nome": "Outras taxas da Caixa"}'::jsonb)
  ) as f(dados)
  where exists (select 1 from public.grupos_despesa g where g.cliente_id = p_id and g.id = 'gd-vendas')
    and not exists (select 1 from public.categorias_despesa c where c.cliente_id = p_id and c.dados->>'grupoId' = 'gd-vendas' and lower(c.dados->>'nome') = lower(f.dados->>'nome'))
  on conflict do nothing;
end
$$;
revoke all on function public.listas_do_cliente(text) from public, anon, authenticated;
grant execute on function public.listas_do_cliente(text) to service_role;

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

  perform public.listas_do_cliente(p_id);
end
$$;

-- Só uma vez para a A&S Construtora: repetir o arquivo não desfaz o que ela mudar depois.
select public.listas_do_cliente('cliente-9a0e8f2d')
where exists (select 1 from public.clientes where id = 'cliente-9a0e8f2d')
  and not exists (select 1 from public.copia_antes_das_listas where cliente_id = 'cliente-9a0e8f2d');

select c.id, c.nome,
  (select count(*) from public.modelo_etapas x where x.cliente_id = c.id) etapas,
  (select count(*) from public.atividades_empreitada x where x.cliente_id = c.id) atividades,
  (select count(*) from public.funcoes_equipe x where x.cliente_id = c.id) funcoes,
  (select count(*) from public.tipos_material x where x.cliente_id = c.id) tipos,
  (select count(*) from public.categorias_despesa x where x.cliente_id = c.id) categorias
from public.clientes c order by c.id;
