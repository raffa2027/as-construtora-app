import { semAsTrocadas } from '@/domain/logoVersoes'
import { normalizarBase } from '@/dados/normalizar'
import { CHAVES_AVISO, logoVazia, type Aparencia, type BaseDados, type ChaveAviso, type ConfiguracaoApp, type LogoVersoes, type RegraAviso, type Usuario } from '@/domain/tipos'

export type Linha = { id: string; dados: Record<string, unknown>; auth_id?: string }
export type Linhas = Record<string, Linha[]>

/** Cada lista da base vira uma tabela do Supabase. */
const COLECOES = [
  { tabela: 'perfis', chave: 'perfis' },
  { tabela: 'usuarios_app', chave: 'usuarios' },
  { tabela: 'obras', chave: 'obras' },
  { tabela: 'unidades', chave: 'unidades' },
  { tabela: 'etapas', chave: 'etapas' },
  { tabela: 'avancos', chave: 'avancos' },
  { tabela: 'diarios', chave: 'diarios' },
  { tabela: 'atendimentos_pos_obra', chave: 'atendimentosPosObra' },
  { tabela: 'entradas_estoque', chave: 'entradasEstoque' },
  { tabela: 'pessoas', chave: 'pessoas' },
  { tabela: 'tipos_documento', chave: 'tiposDocumento' },
  { tabela: 'funcoes_equipe', chave: 'funcoesEquipe' },
  { tabela: 'modelo_etapas', chave: 'modeloEtapas' },
  { tabela: 'orcamentos', chave: 'orcamentos' },
  { tabela: 'materiais', chave: 'materiais' },
  { tabela: 'tipos_material', chave: 'tiposMaterial' },
  { tabela: 'pedidos_compra', chave: 'pedidos' },
  { tabela: 'recebimentos_compra', chave: 'recebimentos' },
  { tabela: 'saidas_estoque', chave: 'saidasEstoque' },
  { tabela: 'alteracoes_parceiro', chave: 'alteracoesParceiro' },
  { tabela: 'grupos_despesa', chave: 'gruposDespesa' },
  { tabela: 'categorias_despesa', chave: 'categoriasDespesa' },
  { tabela: 'despesas', chave: 'despesas' },
  { tabela: 'atividades_empreitada', chave: 'atividadesEmpreitada' },
  { tabela: 'contratos_empreitada', chave: 'contratosEmpreitada' },
  { tabela: 'pagamentos_empreitada', chave: 'pagamentosEmpreitada' },
  { tabela: 'contratos_servico', chave: 'contratosServico' },
  { tabela: 'pagamentos_compra', chave: 'pagamentosCompra' },
  { tabela: 'condicoes_pagamento', chave: 'condicoesPagamento' },
  { tabela: 'contas_recorrentes', chave: 'contasRecorrentes' },
  { tabela: 'dados_fiscais_obra', chave: 'dadosFiscaisObra' },
  { tabela: 'empresas', chave: 'empresas' },
  { tabela: 'configuracoes_vendas', chave: 'configuracoesVendas' },
  { tabela: 'matriculas_unidade', chave: 'matriculasUnidade' },
  { tabela: 'laudos_unidade', chave: 'laudosUnidade' },
  { tabela: 'vendas_unidade', chave: 'vendasUnidade' },
  { tabela: 'mensagens_conversa', chave: 'mensagens' },
  { tabela: 'mensagens_apagadas', chave: 'mensagensApagadas' },
  { tabela: 'leituras_conversa', chave: 'leiturasConversa' },
  { tabela: 'planos_pagamento_compra', chave: 'planosPagamentoCompra' },
  { tabela: 'documentos', chave: 'documentos' },
  { tabela: 'revisoes_documento', chave: 'revisoes' },
  { tabela: 'revogacoes_documento', chave: 'revogacoesDocumento' },
  { tabela: 'overrides_permissao', chave: 'overridesPermissao' },
] as const

// 'empresas_contas' é só de leitura: o servidor a preenche a partir do cadastro da empresa e só a entrega a quem tem a permissão.
export const TABELAS: string[] = [...COLECOES.map((item) => item.tabela), 'configuracao', 'horas_avisos', 'empresas_contas']

const CONFIG_ID = 'app'

/** O que só vale no aparelho não sobe: senha (quem guarda é o login do Supabase), foto (vai pelo Storage) e contagem de tentativas. */
function usuarioParaNuvem(usuario: Usuario): Record<string, unknown> {
  const { senhaHash: _senha, foto: _foto, apagarFoto: _apagar, tentativasFalhas: _tentativas, bloqueioAte: _ate, ...resto } = usuario
  return resto
}

export function separarEmLinhas(base: BaseDados): Linhas {
  const linhas: Linhas = {}
  for (const { tabela, chave } of COLECOES) {
    linhas[tabela] = (base[chave] as { id: string }[]).map((item) => ({
      id: item.id,
      dados: (chave === 'usuarios' ? usuarioParaNuvem(item as Usuario) : item) as Record<string, unknown>,
      ...(chave === 'usuarios' ? { auth_id: item.id } : {}),
    }))
  }
  linhas.configuracao = [{ id: CONFIG_ID, dados: { configuracao: base.configuracao, avisos: base.avisos.regras, aparencia: base.aparencia, logoVersoes: base.logoVersoes } }]
  linhas.horas_avisos = Object.entries(base.avisos.horasPorUsuario).map(([id, horas]) => ({ id, dados: horas as Record<string, unknown> }))
  return linhas
}

/** Monta a base do aparelho com o que veio da nuvem. Logo e fotos em cache são mantidas. */
export function montarBase(linhas: Linhas, anterior: BaseDados | null): BaseDados {
  const doEstado = (tabela: string) => (linhas[tabela] ?? []).map((linha) => linha.dados)
  const config = (linhas.configuracao ?? []).find((linha) => linha.id === CONFIG_ID)?.dados as { configuracao?: ConfiguracaoApp; avisos?: Record<ChaveAviso, RegraAviso>; aparencia?: Aparencia; logoVersoes?: LogoVersoes } | undefined
  const horas: BaseDados['avisos']['horasPorUsuario'] = {}
  for (const linha of linhas.horas_avisos ?? []) horas[linha.id] = linha.dados as Partial<Record<ChaveAviso, string>>
  const bruta = {
    versao: 1,
    perfis: doEstado('perfis'),
    usuarios: doEstado('usuarios_app').map((usuario) => ({
      senhaHash: '',
      ...usuario,
      foto: anterior?.usuarios.find((item) => item.id === usuario.id)?.foto ?? null,
    })),
    obras: doEstado('obras'),
    unidades: doEstado('unidades'),
    etapas: doEstado('etapas'),
    avancos: doEstado('avancos'),
    diarios: doEstado('diarios'),
    atendimentosPosObra: doEstado('atendimentos_pos_obra'),
    entradasEstoque: doEstado('entradas_estoque'),
    pessoas: doEstado('pessoas'),
    tiposDocumento: doEstado('tipos_documento'),
    funcoesEquipe: doEstado('funcoes_equipe'),
    modeloEtapas: doEstado('modelo_etapas'),
    orcamentos: doEstado('orcamentos'),
    materiais: doEstado('materiais'),
    tiposMaterial: doEstado('tipos_material'),
    pedidos: doEstado('pedidos_compra'),
    recebimentos: doEstado('recebimentos_compra'),
    saidasEstoque: doEstado('saidas_estoque'),
    alteracoesParceiro: doEstado('alteracoes_parceiro'),
    gruposDespesa: doEstado('grupos_despesa'),
    categoriasDespesa: doEstado('categorias_despesa'),
    despesas: doEstado('despesas'),
    atividadesEmpreitada: doEstado('atividades_empreitada'),
    contratosEmpreitada: doEstado('contratos_empreitada'),
    pagamentosEmpreitada: doEstado('pagamentos_empreitada'),
    contratosServico: doEstado('contratos_servico'),
    pagamentosCompra: doEstado('pagamentos_compra'),
    condicoesPagamento: doEstado('condicoes_pagamento'),
    contasRecorrentes: doEstado('contas_recorrentes'),
    dadosFiscaisObra: doEstado('dados_fiscais_obra'),
    empresas: doEstado('empresas').map((empresa) => ({
      ...empresa,
      // Sem a permissão a tabela vem vazia; o que ainda estiver no cadastro antigo vale até ser apagado.
      contas: (linhas.empresas_contas ?? []).find((linha) => linha.id === empresa.id)?.dados.contas ?? empresa.contas ?? [],
    })),
    configuracoesVendas: doEstado('configuracoes_vendas'),
    matriculasUnidade: doEstado('matriculas_unidade'),
    laudosUnidade: doEstado('laudos_unidade'),
    vendasUnidade: doEstado('vendas_unidade'),
    mensagens: doEstado('mensagens_conversa'),
    mensagensApagadas: doEstado('mensagens_apagadas'),
    leiturasConversa: doEstado('leituras_conversa'),
    planosPagamentoCompra: doEstado('planos_pagamento_compra'),
    documentos: doEstado('documentos'),
    revisoes: doEstado('revisoes_documento'),
    revogacoesDocumento: doEstado('revogacoes_documento'),
    overridesPermissao: doEstado('overrides_permissao'),
    logo: anterior ? semAsTrocadas(anterior.logo, anterior.logoVersoes, config?.logoVersoes) : logoVazia(),
    logoVersoes: config?.logoVersoes,
    eventosAcesso: [],
    recuperacoesEmail: [],
    configuracao: config?.configuracao,
    aparencia: config?.aparencia,
    avisos: { regras: config?.avisos, horasPorUsuario: horas },
  }
  return normalizarBase(bruta as unknown as BaseDados)
}

export type Mudancas = Record<string, { gravar: Linha[]; apagar: string[] }>

/** O que mudou entre duas bases, tabela por tabela. */
export function diferencas(antes: BaseDados, depois: BaseDados): Mudancas {
  const a = separarEmLinhas(antes)
  const d = separarEmLinhas(depois)
  const mudancas: Mudancas = {}
  for (const tabela of TABELAS) {
    const antigas = new Map((a[tabela] ?? []).map((linha) => [linha.id, JSON.stringify(linha.dados)]))
    const novas = d[tabela] ?? []
    const gravar = novas.filter((linha) => antigas.get(linha.id) !== JSON.stringify(linha.dados))
    const presentes = new Set(novas.map((linha) => linha.id))
    const apagar = [...antigas.keys()].filter((id) => !presentes.has(id))
    if (gravar.length || apagar.length) mudancas[tabela] = { gravar, apagar }
  }
  return mudancas
}

export { CHAVES_AVISO }
