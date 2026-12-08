import type { Resultado } from '@/domain/operacoes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { ItemSinapi } from '@/domain/sinapi/importacao'
import type {
  BaseDados,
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
 * Orçamento por etapa. Cada etapa tem revisões: a 1 nasce em elaboração, é enviada, o administrador aprova ou devolve.
 * Aprovada, trava; mudar abre a revisão seguinte e a anterior fica guardada como "substituída" quando a nova for aprovada.
 * O preço de cada item da SINAPI fica congelado no mês em que foi orçado.
 */

export const SEM_PERMISSAO_ORCAMENTO = 'Seu perfil não pode alterar o orçamento desta obra.'
export const SEM_PERMISSAO_APROVAR = 'Só quem aprova orçamentos pode fazer isso.'
const SITUACOES_ABERTAS: SituacaoOrcamento[] = ['em_elaboracao', 'aguardando', 'devolvido']
const SITUACOES_EDITAVEIS: SituacaoOrcamento[] = ['em_elaboracao', 'devolvido']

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
export function totaisDoOrcamento(orcamento: Pick<OrcamentoEtapa, 'itens' | 'empreitada'>): TotaisDoOrcamento {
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
  const empreitada = arredondar(Math.max(0, orcamento.empreitada))
  return somarTotais(totais, { ...totaisVazios(), empreitada, total: empreitada })
}

/** Avisos que não impedem salvar: o engenheiro decide se é isso mesmo. */
export function avisosDoOrcamento(orcamento: Pick<OrcamentoEtapa, 'itens' | 'empreitada'>): string[] {
  const avisos: string[] = []
  const totais = totaisDoOrcamento(orcamento)
  if (totais.maoDeObraSinapi > 0 && totais.empreitada > 0) {
    avisos.push('Esta etapa tem mão de obra da SINAPI e também empreitada digitada. Confira se a mão de obra não está sendo contada duas vezes.')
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

export function revisoesDaEtapa(base: Pick<BaseDados, 'orcamentos'>, etapaId: string): OrcamentoEtapa[] {
  return base.orcamentos.filter((item) => item.etapaId === etapaId).sort((a, b) => a.revisao - b.revisao)
}

/** A revisão em andamento: em elaboração, aguardando ou devolvida. Só há uma por etapa. */
export function orcamentoAberto(base: Pick<BaseDados, 'orcamentos'>, etapaId: string): OrcamentoEtapa | null {
  return revisoesDaEtapa(base, etapaId).find((item) => SITUACOES_ABERTAS.includes(item.situacao)) ?? null
}

/** A revisão aprovada que vale hoje, se houver. */
export function orcamentoVigente(base: Pick<BaseDados, 'orcamentos'>, etapaId: string): OrcamentoEtapa | null {
  return revisoesDaEtapa(base, etapaId).find((item) => item.situacao === 'aprovado') ?? null
}

export function situacaoDaEtapa(base: Pick<BaseDados, 'orcamentos'>, etapaId: string): SituacaoDaEtapa {
  const aberto = orcamentoAberto(base, etapaId)
  if (aberto) return aberto.situacao as SituacaoDaEtapa
  return orcamentoVigente(base, etapaId) ? 'aprovado' : 'sem_orcamento'
}

export type ResumoDaEtapa = {
  etapa: Etapa
  situacao: SituacaoDaEtapa
  /** Há uma revisão em andamento sobre um orçamento já aprovado. */
  emRevisao: boolean
  aberto: OrcamentoEtapa | null
  vigente: OrcamentoEtapa | null
  /** Total que conta para a obra: o da revisão aprovada. */
  totalAprovado: number
  /** Total da revisão em andamento, ainda sem valer. */
  totalEmAndamento: number
}

export type ResumoDaObra = {
  etapas: ResumoDaEtapa[]
  /** Etapas com orçamento aprovado, de quantas há na obra. */
  etapasOrcadas: number
  etapasTotal: number
  /** Soma das etapas aprovadas. */
  totalAprovado: number
  /** Soma do que está em elaboração, aguardando ou devolvido e ainda não vale. */
  totalEmAndamento: number
}

export function resumoDaObra(base: BaseDados, obraId: string): ResumoDaObra {
  const etapas = base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem)
  const resumos = etapas.map((etapa): ResumoDaEtapa => {
    const aberto = orcamentoAberto(base, etapa.id)
    const vigente = orcamentoVigente(base, etapa.id)
    return {
      etapa,
      situacao: situacaoDaEtapa(base, etapa.id),
      emRevisao: Boolean(aberto && vigente),
      aberto,
      vigente,
      totalAprovado: vigente ? totaisDoOrcamento(vigente).total : 0,
      totalEmAndamento: aberto ? totaisDoOrcamento(aberto).total : 0,
    }
  })
  return {
    etapas: resumos,
    etapasOrcadas: resumos.filter((item) => item.vigente).length,
    etapasTotal: resumos.length,
    totalAprovado: resumos.reduce((soma, item) => arredondar(soma + item.totalAprovado), 0),
    totalEmAndamento: resumos.reduce((soma, item) => arredondar(soma + item.totalEmAndamento), 0),
  }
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

export type EntradaOrcamento = { itens: ItemOrcamento[]; empreitada: number }

function nomeDoItem(item: ItemOrcamento, indice: number): string {
  const nome = item.descricao.trim()
  return `Item ${indice + 1}${nome ? ` (${nome.length > 40 ? `${nome.slice(0, 40)}…` : nome})` : ''}`
}

/** Salvar aceita rascunho: só barra o que não faz sentido (quantidade negativa, item sem descrição, id repetido). */
function erroAoSalvar(entrada: EntradaOrcamento): string | null {
  if (!Number.isFinite(entrada.empreitada) || entrada.empreitada < 0) return 'A empreitada não pode ser negativa.'
  const ids = new Set<string>()
  for (const [indice, item] of entrada.itens.entries()) {
    const nome = nomeDoItem(item, indice)
    if (ids.has(item.id)) return `${nome}: o item aparece duas vezes.`
    ids.add(item.id)
    if (!item.descricao.trim()) return `${nome}: informe a descrição.`
    if (!item.unidade.trim()) return `${nome}: informe a unidade.`
    if (!Number.isFinite(item.quantidade) || item.quantidade < 0) return `${nome}: a quantidade não pode ser negativa.`
    if (item.origem === 'proprio') {
      if (item.precoProprio === null || !Number.isFinite(item.precoProprio) || item.precoProprio < 0) return `${nome}: o preço não pode ser negativo.`
      if (!item.tipoCusto) return `${nome}: escolha o tipo de custo.`
    } else if (item.precoSinapi === null || !Number.isFinite(item.precoSinapi) || !item.mes) {
      return `${nome}: faltam o preço e o mês da tabela SINAPI.`
    }
  }
  return null
}

/** Enviar exige orçamento completo: ao menos um item, nenhuma quantidade zerada e nenhum item sem preço. */
export function problemasParaEnviar(orcamento: Pick<OrcamentoEtapa, 'itens'>): string[] {
  const problemas: string[] = []
  if (orcamento.itens.length === 0) problemas.push('Inclua ao menos um item no orçamento.')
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

/** Salva o orçamento da etapa. Cria a revisão 1 na primeira vez; depois grava na revisão em andamento. */
export function salvarOrcamento(base: BaseDados, autorId: string, etapaId: string, entrada: EntradaOrcamento, relogio: Relogio): Resultado {
  const etapa = base.etapas.find((item) => item.id === etapaId)
  if (!etapa) return { ok: false, erro: 'Etapa não encontrada.' }
  const atual = permitido(base, autorId, etapa.obraId, 'lancar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO_ORCAMENTO }
  const erro = erroAoSalvar(entrada)
  if (erro) return { ok: false, erro }
  const agora = relogio.agora()
  const aberto = orcamentoAberto(base, etapaId)
  if (aberto) {
    if (!SITUACOES_EDITAVEIS.includes(aberto.situacao)) return { ok: false, erro: 'Este orçamento está aguardando aprovação. Retire o envio para alterar.' }
    const novo: OrcamentoEtapa = { ...aberto, itens: entrada.itens, empreitada: entrada.empreitada, situacao: 'em_elaboracao', atualizadoEm: agora, atualizadoPorId: atual.usuario.id }
    return { ok: true, id: novo.id, base: trocar(base, novo) }
  }
  const revisoes = revisoesDaEtapa(base, etapaId)
  if (revisoes.length > 0) return { ok: false, erro: 'Este orçamento já foi aprovado. Abra uma revisão para alterá-lo.' }
  const novo: OrcamentoEtapa = {
    id: relogio.novoId(),
    obraId: etapa.obraId,
    etapaId,
    revisao: 1,
    situacao: 'em_elaboracao',
    itens: entrada.itens,
    empreitada: entrada.empreitada,
    criadoEm: agora,
    criadoPorId: atual.usuario.id,
    atualizadoEm: agora,
    atualizadoPorId: atual.usuario.id,
    enviadoEm: null,
    enviadoPorId: null,
    enviadoPorNome: null,
    decididoEm: null,
    decididoPorId: null,
    decididoPorNome: null,
    motivoDevolucao: null,
    baseadoNaRevisao: null,
  }
  return { ok: true, id: novo.id, base: { ...base, orcamentos: [...base.orcamentos, novo] } }
}

/** Abre a revisão seguinte de um orçamento aprovado, copiando os itens. A aprovada continua valendo até a nova ser aprovada. */
export function abrirRevisao(base: BaseDados, autorId: string, etapaId: string, relogio: Relogio): Resultado {
  const etapa = base.etapas.find((item) => item.id === etapaId)
  if (!etapa) return { ok: false, erro: 'Etapa não encontrada.' }
  const atual = permitido(base, autorId, etapa.obraId, 'lancar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO_ORCAMENTO }
  if (orcamentoAberto(base, etapaId)) return { ok: false, erro: 'Esta etapa já tem uma revisão em andamento.' }
  const vigente = orcamentoVigente(base, etapaId)
  if (!vigente) return { ok: false, erro: 'Só um orçamento aprovado pode ser revisado.' }
  const agora = relogio.agora()
  const ultima = Math.max(...revisoesDaEtapa(base, etapaId).map((item) => item.revisao))
  const novo: OrcamentoEtapa = {
    ...vigente,
    id: relogio.novoId(),
    revisao: ultima + 1,
    situacao: 'em_elaboracao',
    itens: vigente.itens.map((item) => ({ ...item, partes: item.partes ? { ...item.partes } : null })),
    criadoEm: agora,
    criadoPorId: atual.usuario.id,
    atualizadoEm: agora,
    atualizadoPorId: atual.usuario.id,
    enviadoEm: null,
    enviadoPorId: null,
    enviadoPorNome: null,
    decididoEm: null,
    decididoPorId: null,
    decididoPorNome: null,
    motivoDevolucao: null,
    baseadoNaRevisao: vigente.revisao,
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
        if (item.etapaId === orcamento.etapaId && item.situacao === 'aprovado') return { ...item, situacao: 'substituido' as const }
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
