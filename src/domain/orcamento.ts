import type { Resultado } from '@/domain/operacoes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { ItemSinapi } from '@/domain/sinapi/importacao'
import type {
  BaseDados,
  EmpreitadaOrcamento,
  Etapa,
  ItemOrcamento,
  ModoComposicao,
  OrcamentoEtapa,
  Perfil,
  Relogio,
  SituacaoOrcamento,
  TipoCustoProprio,
  Usuario,
} from '@/domain/tipos'

/**
 * Orçamento por etapa. A etapa pode ter vários orçamentos: o 1 é o original e os seguintes são complementos, que só
 * acrescentam itens e são aprovados à parte. Cada orçamento nasce em elaboração, é enviado, e o administrador aprova ou devolve.
 * Aprovado, trava; corrigir abre a revisão seguinte do mesmo orçamento, e a anterior fica guardada como "substituída".
 * O preço de cada item da SINAPI fica congelado no mês em que foi orçado.
 */

export const SEM_PERMISSAO_ORCAMENTO = 'Seu perfil não pode alterar o orçamento desta obra.'
export const SEM_PERMISSAO_APROVAR = 'Só quem aprova orçamentos pode fazer isso.'
const SITUACOES_ABERTAS: SituacaoOrcamento[] = ['em_elaboracao', 'aguardando', 'devolvido']
const SITUACOES_EDITAVEIS: SituacaoOrcamento[] = ['em_elaboracao', 'devolvido']

/** Unidades que o item próprio aceita. Os códigos seguem os da SINAPI (M2, M3, KG…), para tudo ficar escrito do mesmo jeito. */
export const UNIDADES_DO_ITEM_PROPRIO: { valor: string; rotulo: string }[] = [
  { valor: 'UN', rotulo: 'Unidade (un)' },
  { valor: 'M', rotulo: 'Metro (m)' },
  { valor: 'M2', rotulo: 'Metro quadrado (m²)' },
  { valor: 'M3', rotulo: 'Metro cúbico (m³)' },
  { valor: 'KG', rotulo: 'Quilo (kg)' },
  { valor: 'T', rotulo: 'Tonelada (t)' },
  { valor: 'L', rotulo: 'Litro (l)' },
  { valor: 'SC', rotulo: 'Saco (sc)' },
  { valor: 'CX', rotulo: 'Caixa (cx)' },
  { valor: 'PC', rotulo: 'Peça (pç)' },
  { valor: 'CJ', rotulo: 'Conjunto (cj)' },
  { valor: 'RL', rotulo: 'Rolo (rl)' },
  { valor: 'H', rotulo: 'Hora (h)' },
  { valor: 'DIA', rotulo: 'Dia' },
  { valor: 'MES', rotulo: 'Mês' },
  { valor: 'VB', rotulo: 'Verba (vb)' },
]

export type SituacaoDaEtapa = 'sem_orcamento' | 'em_elaboracao' | 'aguardando' | 'aprovado' | 'devolvido'

export const ROTULO_SITUACAO: Record<SituacaoDaEtapa | 'substituido', string> = {
  sem_orcamento: 'Sem orçamento',
  em_elaboracao: 'Em elaboração',
  aguardando: 'Aguardando aprovação',
  aprovado: 'Aprovado',
  devolvido: 'Devolvido',
  substituido: 'Substituído',
}

function arredondar(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100
}

// ---------------------------------------------------------------- preço e totais de um item

/** Preço unitário do item: SINAPI inteira, só a parte de material, ou o preço digitado do item próprio. */
export function precoDoItem(item: ItemOrcamento): number {
  if (item.origem === 'proprio') return item.precoProprio ?? 0
  if (item.origem === 'composicao' && item.modo !== 'com_mao_de_obra') return item.partes?.material ?? 0
  return item.precoSinapi ?? 0
}

export function totalDoItem(item: ItemOrcamento): number {
  return arredondar(item.quantidade * precoDoItem(item))
}

export type TotaisDoOrcamento = {
  materialSinapi: number
  maoDeObraSinapi: number
  /** Equipamento e o que a SINAPI não classifica, mais a diferença de arredondamento da composição. */
  outrosSinapi: number
  empreitada: number
  proprios: number
  total: number
}

export function totaisVazios(): TotaisDoOrcamento {
  return { materialSinapi: 0, maoDeObraSinapi: 0, outrosSinapi: 0, empreitada: 0, proprios: 0, total: 0 }
}

function somarTotais(a: TotaisDoOrcamento, b: TotaisDoOrcamento): TotaisDoOrcamento {
  return {
    materialSinapi: arredondar(a.materialSinapi + b.materialSinapi),
    maoDeObraSinapi: arredondar(a.maoDeObraSinapi + b.maoDeObraSinapi),
    outrosSinapi: arredondar(a.outrosSinapi + b.outrosSinapi),
    empreitada: arredondar(a.empreitada + b.empreitada),
    proprios: arredondar(a.proprios + b.proprios),
    total: arredondar(a.total + b.total),
  }
}

/** Soma do orçamento separada em material SINAPI, mão de obra SINAPI, empreitada digitada e itens próprios. */
export function totaisDoOrcamento(orcamento: Pick<OrcamentoEtapa, 'itens' | 'empreitadas'>): TotaisDoOrcamento {
  let totais = totaisVazios()
  for (const item of orcamento.itens) {
    const linha = totalDoItem(item)
    const parcial = totaisVazios()
    if (item.origem === 'proprio') {
      parcial.proprios = linha
    } else if (item.origem === 'composicao' && item.modo !== 'com_mao_de_obra') {
      parcial.materialSinapi = linha
    } else {
      const partes = item.partes ?? { material: 0, maoDeObra: 0, equipamento: 0, outros: 0 }
      parcial.materialSinapi = arredondar(item.quantidade * partes.material)
      parcial.maoDeObraSinapi = arredondar(item.quantidade * partes.maoDeObra)
      // O que sobra para fechar na linha (equipamento, outros e arredondamento) vai junto, para a soma bater.
      parcial.outrosSinapi = arredondar(linha - parcial.materialSinapi - parcial.maoDeObraSinapi)
    }
    parcial.total = linha
    totais = somarTotais(totais, parcial)
  }
  const empreitada = orcamento.empreitadas.reduce((soma, item) => arredondar(soma + Math.max(0, item.valor)), 0)
  return somarTotais(totais, { ...totaisVazios(), empreitada, total: empreitada })
}

/** Avisos que não impedem salvar: o engenheiro decide se é isso mesmo. */
export function avisosDoOrcamento(orcamento: Pick<OrcamentoEtapa, 'itens' | 'empreitadas'>): string[] {
  const avisos: string[] = []
  const totais = totaisDoOrcamento(orcamento)
  if (totais.maoDeObraSinapi > 0 && totais.empreitada > 0) {
    avisos.push('Este orçamento tem mão de obra da SINAPI e também empreitada digitada. Confira se a mão de obra não está sendo contada duas vezes.')
  }
  return avisos
}

// ---------------------------------------------------------------- criação de itens

export type DadosDeItemSinapi = Pick<ItemSinapi, 'tipo' | 'codigo' | 'descricao' | 'unidade' | 'preco' | 'material' | 'maoDeObra' | 'equipamento' | 'outros'>

export type ResultadoItem = { ok: true; item: ItemOrcamento } | { ok: false; erro: string }

/** Item da SINAPI, com o preço do mês congelado. A composição entra sem mão de obra, a menos que se peça o contrário. */
export function itemDaSinapi(dados: DadosDeItemSinapi, mes: string, quantidade: number, id: string, modo: ModoComposicao = 'sem_mao_de_obra'): ResultadoItem {
  if (dados.preco === null || !Number.isFinite(dados.preco)) return { ok: false, erro: 'Este item não tem preço em Goiás neste mês.' }
  return {
    ok: true,
    item: {
      id,
      origem: dados.tipo,
      codigo: dados.codigo,
      descricao: dados.descricao,
      unidade: dados.unidade,
      quantidade,
      mes,
      modo: dados.tipo === 'composicao' ? modo : null,
      precoSinapi: dados.preco,
      partes: { material: dados.material, maoDeObra: dados.maoDeObra, equipamento: dados.equipamento, outros: dados.outros },
      precoProprio: null,
      tipoCusto: null,
    },
  }
}

export function itemProprio(entrada: { id: string; descricao: string; unidade: string; quantidade: number; preco: number; tipoCusto: TipoCustoProprio }): ItemOrcamento {
  return {
    id: entrada.id,
    origem: 'proprio',
    codigo: null,
    descricao: entrada.descricao,
    unidade: entrada.unidade,
    quantidade: entrada.quantidade,
    mes: null,
    modo: null,
    precoSinapi: null,
    partes: null,
    precoProprio: entrada.preco,
    tipoCusto: entrada.tipoCusto,
  }
}

/** Troca a composição entre "sem mão de obra" e "com mão de obra", sem consultar a tabela: o preço do mês está guardado. */
export function trocarModoDoItem(item: ItemOrcamento, modo: ModoComposicao): ItemOrcamento {
  return item.origem === 'composicao' ? { ...item, modo } : item
}

// ---------------------------------------------------------------- consultas

export function tituloDoOrcamento(numero: number): string {
  return numero === 1 ? 'Orçamento 1 (original)' : `Orçamento ${numero} (complemento)`
}

/** Todas as revisões de todos os orçamentos da etapa, na ordem. */
export function revisoesDaEtapa(base: Pick<BaseDados, 'orcamentos'>, etapaId: string): OrcamentoEtapa[] {
  return base.orcamentos.filter((item) => item.etapaId === etapaId).sort((a, b) => a.numero - b.numero || a.revisao - b.revisao)
}

/** Um orçamento da etapa com as suas revisões. */
export type GrupoOrcamento = {
  numero: number
  revisoes: OrcamentoEtapa[]
  /** A revisão em andamento: em elaboração, aguardando ou devolvida. Só há uma por orçamento. */
  aberto: OrcamentoEtapa | null
  /** A revisão aprovada que vale hoje, se houver. */
  vigente: OrcamentoEtapa | null
}

export function gruposDaEtapa(base: Pick<BaseDados, 'orcamentos'>, etapaId: string): GrupoOrcamento[] {
  const revisoes = revisoesDaEtapa(base, etapaId)
  const numeros = [...new Set(revisoes.map((item) => item.numero))]
  return numeros.map((numero) => {
    const doNumero = revisoes.filter((item) => item.numero === numero)
    return {
      numero,
      revisoes: doNumero,
      aberto: doNumero.find((item) => SITUACOES_ABERTAS.includes(item.situacao)) ?? null,
      vigente: doNumero.find((item) => item.situacao === 'aprovado') ?? null,
    }
  })
}

/** Complemento (orçamento 2 em diante) que ainda não foi aprovado e segue aberto: em elaboração, aguardando ou devolvido. */
export function complementoEmAndamento(base: Pick<BaseDados, 'orcamentos'>, etapaId: string): OrcamentoEtapa | null {
  return gruposDaEtapa(base, etapaId).find((item) => item.numero > 1 && !item.vigente && item.aberto)?.aberto ?? null
}

export function orcamentoAberto(base: Pick<BaseDados, 'orcamentos'>, etapaId: string, numero: number): OrcamentoEtapa | null {
  return gruposDaEtapa(base, etapaId).find((item) => item.numero === numero)?.aberto ?? null
}

export function orcamentoVigente(base: Pick<BaseDados, 'orcamentos'>, etapaId: string, numero: number): OrcamentoEtapa | null {
  return gruposDaEtapa(base, etapaId).find((item) => item.numero === numero)?.vigente ?? null
}

/** Situação da etapa como um todo: o que pede atenção primeiro (aguardando, devolvido, em elaboração), senão aprovado. */
export function situacaoDaEtapa(base: Pick<BaseDados, 'orcamentos'>, etapaId: string): SituacaoDaEtapa {
  const grupos = gruposDaEtapa(base, etapaId)
  const abertas = grupos.map((item) => item.aberto?.situacao)
  for (const situacao of ['aguardando', 'devolvido', 'em_elaboracao'] as const) {
    if (abertas.includes(situacao)) return situacao
  }
  return grupos.some((item) => item.vigente) ? 'aprovado' : 'sem_orcamento'
}

export type ResumoDaEtapa = {
  etapa: Etapa
  situacao: SituacaoDaEtapa
  grupos: GrupoOrcamento[]
  /** Soma dos orçamentos aprovados: é o que conta para a obra. */
  totalAprovado: number
  /** Soma do que está em andamento e ainda não vale. */
  totalEmAndamento: number
}

export type ResumoDaObra = {
  etapas: ResumoDaEtapa[]
  /** Etapas com ao menos um orçamento aprovado, de quantas há na obra. */
  etapasOrcadas: number
  etapasTotal: number
  /** Soma das etapas, só com o que está aprovado. */
  totalAprovado: number
  /** Soma do que está em elaboração, aguardando ou devolvido e ainda não vale. */
  totalEmAndamento: number
}

export function resumoDaObra(base: BaseDados, obraId: string): ResumoDaObra {
  const etapas = base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem)
  const resumos = etapas.map((etapa): ResumoDaEtapa => {
    const grupos = gruposDaEtapa(base, etapa.id)
    return {
      etapa,
      situacao: situacaoDaEtapa(base, etapa.id),
      grupos,
      totalAprovado: grupos.reduce((soma, grupo) => arredondar(soma + (grupo.vigente ? totaisDoOrcamento(grupo.vigente).total : 0)), 0),
      totalEmAndamento: grupos.reduce((soma, grupo) => arredondar(soma + (grupo.aberto ? totaisDoOrcamento(grupo.aberto).total : 0)), 0),
    }
  })
  return {
    etapas: resumos,
    etapasOrcadas: resumos.filter((item) => item.grupos.some((grupo) => grupo.vigente)).length,
    etapasTotal: resumos.length,
    totalAprovado: resumos.reduce((soma, item) => arredondar(soma + item.totalAprovado), 0),
    totalEmAndamento: resumos.reduce((soma, item) => arredondar(soma + item.totalEmAndamento), 0),
  }
}

export type ItemDaEtapaCompleta = { numero: number; revisao: number; item: ItemOrcamento }
export type EmpreitadaDaEtapaCompleta = { numero: number; revisao: number; empreitada: EmpreitadaOrcamento }

export type EtapaCompleta = {
  etapa: Etapa
  /** Os orçamentos que entram na visão, na ordem: o original e os complementos. */
  orcamentos: OrcamentoEtapa[]
  itens: ItemDaEtapaCompleta[]
  empreitadas: EmpreitadaDaEtapaCompleta[]
  totais: TotaisDoOrcamento
  /** Verdadeiro quando a visão inclui orçamento ainda não aprovado. */
  incluiNaoAprovado: boolean
}

/**
 * Visão da etapa inteira, com os itens de todos os orçamentos juntos. É o que alimenta a tela "Etapa completa" e o PDF.
 * Por padrão só entra o aprovado. Com incluirEmAndamento, o engenheiro vê também o que está sendo elaborado, no lugar do aprovado.
 */
export function etapaCompleta(base: BaseDados, etapaId: string, opcoes: { incluirEmAndamento?: boolean } = {}): EtapaCompleta | null {
  const etapa = base.etapas.find((item) => item.id === etapaId)
  if (!etapa) return null
  const orcamentos: OrcamentoEtapa[] = []
  for (const grupo of gruposDaEtapa(base, etapaId)) {
    const escolhido = opcoes.incluirEmAndamento ? (grupo.aberto ?? grupo.vigente) : grupo.vigente
    if (escolhido) orcamentos.push(escolhido)
  }
  const totais = orcamentos.reduce((soma, item) => somarTotais(soma, totaisDoOrcamento(item)), totaisVazios())
  return {
    etapa,
    orcamentos,
    itens: orcamentos.flatMap((o) => o.itens.map((item) => ({ numero: o.numero, revisao: o.revisao, item }))),
    empreitadas: orcamentos.flatMap((o) => o.empreitadas.map((empreitada) => ({ numero: o.numero, revisao: o.revisao, empreitada }))),
    totais,
    incluiNaoAprovado: orcamentos.some((item) => item.situacao !== 'aprovado'),
  }
}

/** Orçamentos esperando decisão, do mais antigo ao mais novo, só nas obras em que a pessoa pode aprovar. */
export function orcamentosParaAprovar(base: BaseDados, usuarioId: string): OrcamentoEtapa[] {
  return aguardandoAprovacao(base).filter((item) => podeAprovarOrcamento(base, usuarioId, item.obraId))
}

/** Orçamentos devolvidos, nas obras em que a pessoa pode corrigir. Quem devolveu não recebe o aviso do que ele mesmo devolveu. */
export function orcamentosDevolvidos(base: BaseDados, usuarioId: string): OrcamentoEtapa[] {
  return base.orcamentos
    .filter((item) => item.situacao === 'devolvido' && item.decididoPorId !== usuarioId && podeEditarOrcamento(base, usuarioId, item.obraId))
    .sort((a, b) => (a.decididoEm ?? '').localeCompare(b.decididoEm ?? ''))
}

/** Orçamentos esperando decisão, do mais antigo ao mais novo. Alimenta o aviso do administrador. */
export function aguardandoAprovacao(base: Pick<BaseDados, 'orcamentos'>): OrcamentoEtapa[] {
  return base.orcamentos.filter((item) => item.situacao === 'aguardando').sort((a, b) => (a.enviadoEm ?? '').localeCompare(b.enviadoEm ?? ''))
}

// ---------------------------------------------------------------- permissões

function ator(base: BaseDados, usuarioId: string): { usuario: Usuario; perfil: Perfil } | null {
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  const perfil = usuario ? base.perfis.find((item) => item.id === usuario.perfilId) : undefined
  return usuario && perfil ? { usuario, perfil } : null
}

function permitido(base: BaseDados, usuarioId: string, obraId: string, acao: 'ver' | 'lancar' | 'aprovar'): { usuario: Usuario; perfil: Perfil } | null {
  const atual = ator(base, usuarioId)
  if (!atual) return null
  if (!pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, 'orcamento', acao)) return null
  if (!obrasVisiveis(base, atual.usuario, atual.perfil).some((obra) => obra.id === obraId)) return null
  return atual
}

export function podeVerOrcamento(base: BaseDados, usuarioId: string, obraId: string): boolean {
  return permitido(base, usuarioId, obraId, 'ver') !== null
}

export function podeEditarOrcamento(base: BaseDados, usuarioId: string, obraId: string): boolean {
  return permitido(base, usuarioId, obraId, 'lancar') !== null
}

export function podeAprovarOrcamento(base: BaseDados, usuarioId: string, obraId: string): boolean {
  return permitido(base, usuarioId, obraId, 'aprovar') !== null
}

// ---------------------------------------------------------------- validação

export type EntradaOrcamento = { itens: ItemOrcamento[]; empreitadas: EmpreitadaOrcamento[] }

function nomeDoItem(item: ItemOrcamento, indice: number): string {
  const nome = item.descricao.trim()
  return `Item ${indice + 1}${nome ? ` (${nome.length > 40 ? `${nome.slice(0, 40)}…` : nome})` : ''}`
}

/** Salvar aceita rascunho: só barra o que não faz sentido (quantidade negativa, item sem descrição, id repetido). */
function erroAoSalvar(base: BaseDados, entrada: EntradaOrcamento): string | null {
  const idsEmpreitada = new Set<string>()
  for (const [indice, empreitada] of entrada.empreitadas.entries()) {
    const nome = `Empreitada ${indice + 1}`
    if (idsEmpreitada.has(empreitada.id)) return `${nome}: aparece duas vezes.`
    idsEmpreitada.add(empreitada.id)
    if (!empreitada.atividade.trim()) return `${nome}: informe a atividade.`
    if (!Number.isFinite(empreitada.valor) || empreitada.valor < 0) return `${nome}: o valor não pode ser negativo.`
    if (empreitada.empreiteiroId && !base.pessoas.some((pessoa) => pessoa.id === empreitada.empreiteiroId)) return `${nome}: o empreiteiro não está no cadastro de parceiros.`
  }
  const ids = new Set<string>()
  for (const [indice, item] of entrada.itens.entries()) {
    const nome = nomeDoItem(item, indice)
    if (ids.has(item.id)) return `${nome}: o item aparece duas vezes.`
    ids.add(item.id)
    if (!item.descricao.trim()) return `${nome}: informe a descrição.`
    const semUnidade = item.origem === 'proprio' && item.tipoCusto === 'mao_de_obra'
    if (!semUnidade && !item.unidade.trim()) return `${nome}: informe a unidade.`
    if (!Number.isFinite(item.quantidade) || item.quantidade < 0) return `${nome}: a quantidade não pode ser negativa.`
    if (item.origem === 'proprio') {
      if (item.precoProprio === null || !Number.isFinite(item.precoProprio) || item.precoProprio < 0) return `${nome}: o preço não pode ser negativo.`
      if (!item.tipoCusto) return `${nome}: escolha o tipo de custo.`
      if (!semUnidade && !UNIDADES_DO_ITEM_PROPRIO.some((unidade) => unidade.valor === item.unidade)) return `${nome}: escolha a unidade na lista.`
    } else if (item.precoSinapi === null || !Number.isFinite(item.precoSinapi) || !item.mes) {
      return `${nome}: faltam o preço e o mês da tabela SINAPI.`
    }
  }
  return null
}

/** Enviar exige orçamento completo: ao menos um item ou uma empreitada, nenhuma quantidade zerada, nenhum item sem preço e nenhuma empreitada sem valor. */
export function problemasParaEnviar(orcamento: Pick<OrcamentoEtapa, 'itens' | 'empreitadas'>): string[] {
  const problemas: string[] = []
  if (orcamento.itens.length === 0 && orcamento.empreitadas.length === 0) problemas.push('Inclua ao menos um item ou uma empreitada no orçamento.')
  for (const [indice, empreitada] of orcamento.empreitadas.entries()) {
    if (!(empreitada.valor > 0)) problemas.push(`Empreitada ${indice + 1} (${empreitada.atividade.trim() || 'sem atividade'}): informe o valor.`)
  }
  for (const [indice, item] of orcamento.itens.entries()) {
    const nome = nomeDoItem(item, indice)
    if (!(item.quantidade > 0)) problemas.push(`${nome}: informe a quantidade.`)
    if (!(precoDoItem(item) > 0)) {
      problemas.push(item.origem === 'composicao' && item.modo !== 'com_mao_de_obra'
        ? `${nome}: a composição não tem parte de material. Use com mão de obra ou tire o item.`
        : `${nome}: o item está sem preço.`)
    }
  }
  return problemas
}

// ---------------------------------------------------------------- operações

function trocar(base: BaseDados, novo: OrcamentoEtapa): BaseDados {
  return { ...base, orcamentos: base.orcamentos.map((item) => (item.id === novo.id ? novo : item)) }
}

function revisaoNova(base: { etapaId: string; obraId: string }, numero: number, revisao: number, autorId: string, agora: string, id: string): OrcamentoEtapa {
  return {
    id,
    obraId: base.obraId,
    etapaId: base.etapaId,
    numero,
    revisao,
    situacao: 'em_elaboracao',
    itens: [],
    empreitadas: [],
    criadoEm: agora,
    criadoPorId: autorId,
    atualizadoEm: agora,
    atualizadoPorId: autorId,
    enviadoEm: null,
    enviadoPorId: null,
    enviadoPorNome: null,
    decididoEm: null,
    decididoPorId: null,
    decididoPorNome: null,
    motivoDevolucao: null,
    baseadoNaRevisao: null,
  }
}

/** Salva o orçamento de número `numero` da etapa. O 1 nasce na primeira vez; depois grava na revisão em andamento. */
export function salvarOrcamento(base: BaseDados, autorId: string, etapaId: string, numero: number, entrada: EntradaOrcamento, relogio: Relogio): Resultado {
  const etapa = base.etapas.find((item) => item.id === etapaId)
  if (!etapa) return { ok: false, erro: 'Etapa não encontrada.' }
  const atual = permitido(base, autorId, etapa.obraId, 'lancar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO_ORCAMENTO }
  const erro = erroAoSalvar(base, entrada)
  if (erro) return { ok: false, erro }
  const agora = relogio.agora()
  const grupo = gruposDaEtapa(base, etapaId).find((item) => item.numero === numero)
  if (grupo?.aberto) {
    if (!SITUACOES_EDITAVEIS.includes(grupo.aberto.situacao)) return { ok: false, erro: `${tituloDoOrcamento(numero)} está aguardando aprovação. Retire o envio para alterar.` }
    const novo: OrcamentoEtapa = { ...grupo.aberto, itens: entrada.itens, empreitadas: entrada.empreitadas, situacao: 'em_elaboracao', atualizadoEm: agora, atualizadoPorId: atual.usuario.id }
    return { ok: true, id: novo.id, base: trocar(base, novo) }
  }
  if (grupo) return { ok: false, erro: `${tituloDoOrcamento(numero)} já foi aprovado. Abra uma revisão para corrigi-lo, ou um complemento para acrescentar.` }
  if (numero !== 1) return { ok: false, erro: 'Orçamento não encontrado.' }
  const novo = { ...revisaoNova({ etapaId, obraId: etapa.obraId }, 1, 1, atual.usuario.id, agora, relogio.novoId()), itens: entrada.itens, empreitadas: entrada.empreitadas }
  return { ok: true, id: novo.id, base: { ...base, orcamentos: [...base.orcamentos, novo] } }
}

/**
 * Abre um orçamento complementar na etapa: um orçamento novo e vazio, só para acrescentar o que faltou.
 * Exige que a etapa já tenha algo aprovado. O original e os outros complementos não mudam.
 */
export function criarComplemento(base: BaseDados, autorId: string, etapaId: string, relogio: Relogio): Resultado {
  const etapa = base.etapas.find((item) => item.id === etapaId)
  if (!etapa) return { ok: false, erro: 'Etapa não encontrada.' }
  const atual = permitido(base, autorId, etapa.obraId, 'lancar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO_ORCAMENTO }
  const grupos = gruposDaEtapa(base, etapaId)
  if (!grupos.some((item) => item.vigente)) return { ok: false, erro: 'Só dá para complementar uma etapa que já tem orçamento aprovado.' }
  const emAndamento = complementoEmAndamento(base, etapaId)
  if (emAndamento) return { ok: false, erro: `${tituloDoOrcamento(emAndamento.numero)} ainda está em andamento. Termine ou descarte esse antes de criar outro complemento.` }
  const numero = Math.max(...grupos.map((item) => item.numero)) + 1
  const novo = revisaoNova({ etapaId, obraId: etapa.obraId }, numero, 1, atual.usuario.id, relogio.agora(), relogio.novoId())
  return { ok: true, id: novo.id, base: { ...base, orcamentos: [...base.orcamentos, novo] } }
}

/** Abre a revisão seguinte de um orçamento aprovado, copiando os itens. A aprovada continua valendo até a nova ser aprovada. */
export function abrirRevisao(base: BaseDados, autorId: string, etapaId: string, numero: number, relogio: Relogio): Resultado {
  const etapa = base.etapas.find((item) => item.id === etapaId)
  if (!etapa) return { ok: false, erro: 'Etapa não encontrada.' }
  const atual = permitido(base, autorId, etapa.obraId, 'lancar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO_ORCAMENTO }
  const grupo = gruposDaEtapa(base, etapaId).find((item) => item.numero === numero)
  if (!grupo) return { ok: false, erro: 'Orçamento não encontrado.' }
  if (grupo.aberto) return { ok: false, erro: `${tituloDoOrcamento(numero)} já tem uma revisão em andamento.` }
  if (!grupo.vigente) return { ok: false, erro: 'Só um orçamento aprovado pode ser revisado.' }
  const agora = relogio.agora()
  const novo: OrcamentoEtapa = {
    ...revisaoNova({ etapaId, obraId: etapa.obraId }, numero, Math.max(...grupo.revisoes.map((item) => item.revisao)) + 1, atual.usuario.id, agora, relogio.novoId()),
    itens: grupo.vigente.itens.map((item) => ({ ...item, partes: item.partes ? { ...item.partes } : null })),
    empreitadas: grupo.vigente.empreitadas.map((item) => ({ ...item })),
    baseadoNaRevisao: grupo.vigente.revisao,
  }
  return { ok: true, id: novo.id, base: { ...base, orcamentos: [...base.orcamentos, novo] } }
}

function achar(base: BaseDados, orcamentoId: string): OrcamentoEtapa | null {
  return base.orcamentos.find((item) => item.id === orcamentoId) ?? null
}

/** Descarta uma revisão ainda não enviada. A revisão 1 descartada deixa a etapa sem orçamento. */
export function descartarOrcamento(base: BaseDados, autorId: string, orcamentoId: string): Resultado {
  const orcamento = achar(base, orcamentoId)
  if (!orcamento) return { ok: false, erro: 'Orçamento não encontrado.' }
  if (!permitido(base, autorId, orcamento.obraId, 'lancar')) return { ok: false, erro: SEM_PERMISSAO_ORCAMENTO }
  if (!SITUACOES_EDITAVEIS.includes(orcamento.situacao)) return { ok: false, erro: 'Só dá para descartar um orçamento que ainda não foi enviado.' }
  return { ok: true, base: { ...base, orcamentos: base.orcamentos.filter((item) => item.id !== orcamentoId) } }
}

/** Envia para aprovação. Fica travado até o administrador decidir ou o envio ser retirado. */
export function enviarParaAprovacao(base: BaseDados, autorId: string, orcamentoId: string, relogio: Relogio): Resultado {
  const orcamento = achar(base, orcamentoId)
  if (!orcamento) return { ok: false, erro: 'Orçamento não encontrado.' }
  const atual = permitido(base, autorId, orcamento.obraId, 'lancar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO_ORCAMENTO }
  if (!SITUACOES_EDITAVEIS.includes(orcamento.situacao)) return { ok: false, erro: 'Este orçamento não está em elaboração.' }
  const problemas = problemasParaEnviar(orcamento)
  if (problemas.length) return { ok: false, erro: `Falta acertar antes de enviar: ${problemas.join(' ')}`, erros: { itens: problemas.join(' ') } }
  const agora = relogio.agora()
  return {
    ok: true,
    id: orcamento.id,
    base: trocar(base, { ...orcamento, situacao: 'aguardando', enviadoEm: agora, enviadoPorId: atual.usuario.id, enviadoPorNome: atual.usuario.nome, motivoDevolucao: null, atualizadoEm: agora }),
  }
}

/** O engenheiro desfaz o envio enquanto o administrador ainda não decidiu. */
export function retirarEnvio(base: BaseDados, autorId: string, orcamentoId: string, relogio: Relogio): Resultado {
  const orcamento = achar(base, orcamentoId)
  if (!orcamento) return { ok: false, erro: 'Orçamento não encontrado.' }
  const atual = permitido(base, autorId, orcamento.obraId, 'lancar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO_ORCAMENTO }
  if (orcamento.situacao !== 'aguardando') return { ok: false, erro: 'Este orçamento não está aguardando aprovação. Talvez já tenha sido decidido: atualize a tela.' }
  return {
    ok: true,
    id: orcamento.id,
    base: trocar(base, { ...orcamento, situacao: 'em_elaboracao', enviadoEm: null, enviadoPorId: null, enviadoPorNome: null, atualizadoEm: relogio.agora(), atualizadoPorId: atual.usuario.id }),
  }
}

/** Aprova um ou vários orçamentos de uma vez. Se algum não puder ser aprovado, nenhum é. */
export function aprovarOrcamentos(base: BaseDados, autorId: string, orcamentoIds: string[], relogio: Relogio): Resultado {
  if (orcamentoIds.length === 0) return { ok: false, erro: 'Escolha ao menos um orçamento.' }
  const agora = relogio.agora()
  let proxima = base
  for (const id of new Set(orcamentoIds)) {
    const orcamento = achar(proxima, id)
    if (!orcamento) return { ok: false, erro: 'Orçamento não encontrado.' }
    const atual = permitido(proxima, autorId, orcamento.obraId, 'aprovar')
    if (!atual) return { ok: false, erro: SEM_PERMISSAO_APROVAR }
    if (orcamento.situacao !== 'aguardando') return { ok: false, erro: 'Este orçamento não está aguardando aprovação. Talvez o engenheiro tenha retirado o envio: atualize a tela.' }
    proxima = {
      ...proxima,
      orcamentos: proxima.orcamentos.map((item) => {
        if (item.id === id) return { ...item, situacao: 'aprovado' as const, decididoEm: agora, decididoPorId: atual.usuario.id, decididoPorNome: atual.usuario.nome, motivoDevolucao: null }
        // A revisão aprovada antes sai de vigor, mas fica guardada.
        if (item.etapaId === orcamento.etapaId && item.numero === orcamento.numero && item.situacao === 'aprovado') return { ...item, situacao: 'substituido' as const }
        return item
      }),
    }
  }
  return { ok: true, base: proxima }
}

/** Devolve ao engenheiro com o motivo. */
export function devolverOrcamento(base: BaseDados, autorId: string, orcamentoId: string, motivo: string, relogio: Relogio): Resultado {
  const orcamento = achar(base, orcamentoId)
  if (!orcamento) return { ok: false, erro: 'Orçamento não encontrado.' }
  const atual = permitido(base, autorId, orcamento.obraId, 'aprovar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO_APROVAR }
  if (orcamento.situacao !== 'aguardando') return { ok: false, erro: 'Este orçamento não está aguardando aprovação. Talvez o engenheiro tenha retirado o envio: atualize a tela.' }
  const texto = motivo.trim()
  if (texto.length < 5) return { ok: false, erro: 'Explique o motivo da devolução.', erros: { motivo: 'Explique o motivo da devolução.' } }
  return {
    ok: true,
    id: orcamento.id,
    base: trocar(base, { ...orcamento, situacao: 'devolvido', decididoEm: relogio.agora(), decididoPorId: atual.usuario.id, decididoPorNome: atual.usuario.nome, motivoDevolucao: texto }),
  }
}
