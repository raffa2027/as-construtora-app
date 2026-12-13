-- Grupos e categorias de despesa: cadastro do aplicativo, igual para todas as obras e para a empresa.
-- Todos que entram leem; só o administrador geral cria, altera e apaga. Traz a lista inicial (você pode editar depois).
-- Rode ANTES de abrir o app atualizado. Pode repetir sem problema (a lista inicial não duplica nem desfaz o que você mudou).

create table if not exists public.grupos_despesa (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
alter table public.grupos_despesa enable row level security;
drop trigger if exists carimbar on public.grupos_despesa;
create trigger carimbar before insert or update on public.grupos_despesa for each row execute function public.carimbar();
drop policy if exists grupos_despesa_ler on public.grupos_despesa;
drop policy if exists grupos_despesa_criar on public.grupos_despesa;
drop policy if exists grupos_despesa_alterar on public.grupos_despesa;
drop policy if exists grupos_despesa_apagar on public.grupos_despesa;
create policy grupos_despesa_ler on public.grupos_despesa for select to authenticated using (public.eu() is not null);
create policy grupos_despesa_criar on public.grupos_despesa for insert to authenticated with check (public.sou_admin());
create policy grupos_despesa_alterar on public.grupos_despesa for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy grupos_despesa_apagar on public.grupos_despesa for delete to authenticated using (public.sou_admin());
grant select, insert, update, delete on public.grupos_despesa to authenticated;
grant select, insert, update, delete on public.grupos_despesa to service_role;

create table if not exists public.categorias_despesa (id text primary key, dados jsonb not null, atualizado_em timestamptz not null default now());
alter table public.categorias_despesa enable row level security;
drop trigger if exists carimbar on public.categorias_despesa;
create trigger carimbar before insert or update on public.categorias_despesa for each row execute function public.carimbar();
drop policy if exists categorias_despesa_ler on public.categorias_despesa;
drop policy if exists categorias_despesa_criar on public.categorias_despesa;
drop policy if exists categorias_despesa_alterar on public.categorias_despesa;
drop policy if exists categorias_despesa_apagar on public.categorias_despesa;
create policy categorias_despesa_ler on public.categorias_despesa for select to authenticated using (public.eu() is not null);
create policy categorias_despesa_criar on public.categorias_despesa for insert to authenticated with check (public.sou_admin());
create policy categorias_despesa_alterar on public.categorias_despesa for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy categorias_despesa_apagar on public.categorias_despesa for delete to authenticated using (public.sou_admin());
grant select, insert, update, delete on public.categorias_despesa to authenticated;
grant select, insert, update, delete on public.categorias_despesa to service_role;

-- Lista inicial. Não mexe no que já existe.
insert into public.grupos_despesa (id, dados) values
  ('gd-terreno', '{"id": "gd-terreno", "nome": "Terreno", "uso": "obra"}'::jsonb),
  ('gd-cartoriais', '{"id": "gd-cartoriais", "nome": "Despesas cartoriais", "uso": "obra"}'::jsonb),
  ('gd-arq-eng', '{"id": "gd-arq-eng", "nome": "Arquitetura e Engenharia", "uso": "obra"}'::jsonb),
  ('gd-concessionarias', '{"id": "gd-concessionarias", "nome": "Concessionárias", "uso": "obra"}'::jsonb),
  ('gd-taxas-obra', '{"id": "gd-taxas-obra", "nome": "Taxas de obra", "uso": "obra"}'::jsonb),
  ('gd-materiais', '{"id": "gd-materiais", "nome": "Compra de materiais", "uso": "obra"}'::jsonb),
  ('gd-mao-de-obra', '{"id": "gd-mao-de-obra", "nome": "Mão de obra", "uso": "obra"}'::jsonb),
  ('gd-vendas', '{"id": "gd-vendas", "nome": "Custos de vendas", "uso": "obra"}'::jsonb),
  ('gd-empresa', '{"id": "gd-empresa", "nome": "Administrativo da empresa", "uso": "empresa"}'::jsonb)
on conflict (id) do nothing;

insert into public.categorias_despesa (id, dados) values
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
on conflict (id) do nothing;
