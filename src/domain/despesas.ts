import { categoriasParaLancar, podeGerirCategorias } from '@/domain/categoriasDespesa'
import { dataValida } from '@/domain/recebimentos'
import type { Resultado } from '@/domain/operacoes'
import { podeAprovarPedido, podeEditarPedido, podeVerPedido } from '@/domain/pedidos'
import type { AnexoRecebimento, ArquivoRevisao, BaseDados, Despesa, Relogio } from '@/domain/tipos'

/**
 * Despesas da obra, lançadas à mão e sempre com categoria. O engenheiro lança e acrescenta anexos; só o administrador corrige, exclui,
 * remove anexo e dispensa o comprovante. É registro do que foi gasto fora do aplicativo.
 */

export const SEM_PERMISSAO_DESPESA = 'Você não tem permissão para lançar despesas nesta obra.'
export const SO_ADMIN_DESPESA_EMPRESA = 'As despesas da empresa são só do administrador.'
export const SO_ADMIN_CORRIGE_DESPESA = 'Só o administrador corrige ou exclui uma despesa lançada.'

export const podeVerDespesas = podeVerPedido
export const podeLancarDespesa = podeEditarPedido
export const podeCorrigirDespesa = podeAprovarPedido

/** As mesmas três perguntas para uma obra ou, com `obraId` nulo, para a empresa (só o administrador). */
export const podeVerDespesasEm = (base: BaseDados, usuarioId: string, obraId: string | null) => (obraId ? podeVerDespesas(base, usuarioId, obraId) : podeGerirCategorias(base, usuarioId))
export const podeLancarDespesaEm = (base: BaseDados, usuarioId: string, obraId: string | null) => (obraId ? podeLancarDespesa(base, usuarioId, obraId) : podeGerirCategorias(base, usuarioId))
export const podeCorrigirDespesaEm = (base: BaseDados, usuarioId: string, obraId: string | null) => (obraId ? podeCorrigirDespesa(base, usuarioId, obraId) : podeGerirCategorias(base, usuarioId))

const arredondar = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100
const ator = (base: BaseDados, usuarioId: string) => base.usuarios.find((item) => item.id === usuarioId) ?? null

/** Quem corrige, exclui, remove anexo e dispensa o comprovante desta despesa: na obra, quem aprova; na empresa, o administrador. */
const podeAdministrarDespesa = (base: BaseDados, usuarioId: string, despesa: Despesa) =>
  despesa.obraId ? podeCorrigirDespesa(base, usuarioId, despesa.obraId) : podeGerirCategorias(base, usuarioId)

export type EntradaDespesa = {
  categoriaId: string
  /** Detalhe opcional. Em branco, a descrição fica só "Categoria · mês de ano". */
  descricao: string
  /** aaaa-mm. Sem ele, vale o mês da data. */
  mesReferencia?: string
  valor: number
  data: string
  recebedor: string
  etapaId: string | null
  observacao: string
  /** Só ao lançar: os arquivos já guardados no aparelho. */
  anexos?: ArquivoRevisao[]
}

function novoAnexo(arquivo: ArquivoRevisao, autor: { id: string; nome: string }, relogio: Relogio): AnexoRecebimento {
  return { ...arquivo, id: relogio.novoId(), criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome }
}

export function salvarDespesa(base: BaseDados, autorId: string, obraId: string | null, despesaId: string | null, entrada: EntradaDespesa, relogio: Relogio): Resultado {
  const autor = ator(base, autorId)
  const empresa = obraId === null
  const corrige = empresa ? podeGerirCategorias(base, autorId) : podeCorrigirDespesa(base, autorId, obraId)
  if (!autor || !(corrige || (!empresa && podeLancarDespesa(base, autorId, obraId)))) return { ok: false, erro: empresa ? SO_ADMIN_DESPESA_EMPRESA : SEM_PERMISSAO_DESPESA }
  const atual = despesaId ? base.despesas.find((item) => item.id === despesaId && item.obraId === obraId) : null
  if (despesaId && !atual) return { ok: false, erro: 'Despesa não encontrada.' }
  if (atual && !corrige) return { ok: false, erro: SO_ADMIN_CORRIGE_DESPESA }
  const erros: Record<string, string> = {}
  const permitidas = categoriasParaLancar(base, empresa ? 'empresa' : 'obra').some((item) => item.categoria.id === entrada.categoriaId)
  if (!entrada.categoriaId) erros.categoriaId = 'Escolha a categoria da despesa.'
  else if (!permitidas && entrada.categoriaId !== atual?.categoriaId) erros.categoriaId = 'Escolha uma categoria da lista.'
  const mes = entrada.mesReferencia || entrada.data.slice(0, 7)
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) erros.mesReferencia = 'Escolha o mês de referência.'
  if (!Number.isFinite(entrada.valor) || !(entrada.valor > 0)) erros.valor = 'Informe o valor.'
  if (!dataValida(entrada.data)) erros.data = 'Informe a data da despesa.'
  if (!empresa && entrada.etapaId && !base.etapas.some((item) => item.id === entrada.etapaId && item.obraId === obraId)) erros.etapaId = 'Esta etapa não é desta obra.'
  const primeiro = Object.values(erros)[0]
  if (primeiro) return { ok: false, erro: primeiro, erros }
  const agora = relogio.agora()
  const detalhe = entrada.descricao.trim().replace(/\s+/g, ' ')
  const categoria = base.categoriasDespesa.find((item) => item.id === entrada.categoriaId)
  const dados = {
    categoriaId: entrada.categoriaId, descricao: tituloDaDespesa(categoria?.nome ?? '', mes, detalhe), detalhe, mesReferencia: mes, valor: arredondar(entrada.valor), data: entrada.data, recebedor: entrada.recebedor.trim(),
    etapaId: empresa ? null : entrada.etapaId || null, observacao: entrada.observacao.trim(),
  }
  if (!atual) {
    const despesa: Despesa = {
      id: relogio.novoId(), obraId, ...dados, anexos: (entrada.anexos ?? []).map((arquivo) => novoAnexo(arquivo, autor, relogio)),
      criadoEm: agora, criadoPorId: autor.id, criadoPorNome: autor.nome,
    }
    return { ok: true, id: despesa.id, base: { ...base, despesas: [...base.despesas, despesa] } }
  }
  const novo: Despesa = { ...atual, ...dados, corrigidoEm: agora, corrigidoPorNome: autor.nome }
  return { ok: true, id: novo.id, base: { ...base, despesas: base.despesas.map((item) => (item.id === novo.id ? novo : item)) } }
}

export function excluirDespesa(base: BaseDados, autorId: string, despesaId: string): Resultado {
  const despesa = base.despesas.find((item) => item.id === despesaId)
  if (!despesa) return { ok: false, erro: 'Despesa não encontrada.' }
  if (!ator(base, autorId) || !podeAdministrarDespesa(base, autorId, despesa)) return { ok: false, erro: SO_ADMIN_CORRIGE_DESPESA }
  return { ok: true, base: { ...base, despesas: base.despesas.filter((item) => item.id !== despesaId) } }
}

export function anexarADespesa(base: BaseDados, autorId: string, despesaId: string, arquivos: ArquivoRevisao[], relogio: Relogio): Resultado {
  const despesa = base.despesas.find((item) => item.id === despesaId)
  if (!despesa) return { ok: false, erro: 'Despesa não encontrada.' }
  const autor = ator(base, autorId)
  if (!autor || !(podeAdministrarDespesa(base, autorId, despesa) || (despesa.obraId && podeLancarDespesa(base, autorId, despesa.obraId)))) return { ok: false, erro: SEM_PERMISSAO_DESPESA }
  if (arquivos.length === 0) return { ok: false, erro: 'Escolha a foto ou o PDF.' }
  const novos = arquivos.map((arquivo) => novoAnexo(arquivo, autor, relogio))
  return { ok: true, id: despesa.id, base: { ...base, despesas: base.despesas.map((item) => (item.id === despesa.id ? { ...item, anexos: [...item.anexos, ...novos] } : item)) } }
}

export function removerAnexoDaDespesa(base: BaseDados, autorId: string, despesaId: string, anexoId: string): Resultado {
  const despesa = base.despesas.find((item) => item.id === despesaId)
  if (!despesa) return { ok: false, erro: 'Despesa não encontrada.' }
  if (!ator(base, autorId) || !podeAdministrarDespesa(base, autorId, despesa)) return { ok: false, erro: 'Só o administrador remove um anexo da despesa.' }
  if (!despesa.anexos.some((item) => item.id === anexoId)) return { ok: false, erro: 'Anexo não encontrado.' }
  return { ok: true, base: { ...base, despesas: base.despesas.map((item) => (item.id === despesa.id ? { ...item, anexos: item.anexos.filter((anexo) => anexo.id !== anexoId) } : item)) } }
}

/** O administrador diz que esta despesa não tem comprovante e está tudo certo: o alerta some. Ele pode desfazer. */
export function dispensarComprovante(base: BaseDados, autorId: string, despesaId: string, dispensar: boolean, relogio: Relogio): Resultado {
  const despesa = base.despesas.find((item) => item.id === despesaId)
  if (!despesa) return { ok: false, erro: 'Despesa não encontrada.' }
  const autor = ator(base, autorId)
  if (!autor || !podeAdministrarDespesa(base, autorId, despesa)) return { ok: false, erro: 'Só o administrador dispensa o comprovante.' }
  const { dispensaComprovanteEm: _a, dispensaComprovantePorNome: _b, ...resto } = despesa
  const novo: Despesa = dispensar ? { ...resto, dispensaComprovanteEm: relogio.agora(), dispensaComprovantePorNome: autor.nome } : resto
  return { ok: true, id: despesa.id, base: { ...base, despesas: base.despesas.map((item) => (item.id === despesa.id ? novo : item)) } }
}

/** Despesas sem nenhum arquivo e sem dispensa, nas obras em que a pessoa corrige e na empresa (o administrador). É o que gera o alerta. */
export function despesasSemComprovante(base: BaseDados, usuarioId: string): Despesa[] {
  return base.despesas
    .filter((item) => item.anexos.length === 0 && !item.dispensaComprovanteEm && podeAdministrarDespesa(base, usuarioId, item))
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))
}

// ---------------------------------------------------------------- referência e repetição

const NOMES_DOS_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "2026-12" vira "dezembro de 2026". */
export function nomeDoMes(mes: string): string {
  const [ano, numero] = mes.split('-')
  return `${NOMES_DOS_MESES[Number(numero) - 1] ?? ''} de ${ano}`
}

/** O mês a que a despesa se refere. As antigas, sem mês de referência, valem pelo mês da data. */
export const mesDaDespesa = (despesa: Pick<Despesa, 'mesReferencia' | 'data'>): string => despesa.mesReferencia || despesa.data.slice(0, 7)

/** O texto padrão da despesa, igual todo mês: "Aluguel da sede · referência novembro de 2026", e o detalhe depois, se houver. */
export const tituloDaDespesa = (categoria: string, mes: string, detalhe: string): string => [categoria, `referência ${nomeDoMes(mes)}`, detalhe].filter(Boolean).join(' · ')

/** "2026-12" → "2027-01"; com `passo` -1, o mês anterior. */
export function somarMeses(mes: string, passo: number): string {
  const [ano, numero] = mes.split('-').map(Number)
  const total = ano * 12 + (numero - 1) + passo
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

/** A despesa mais recente desta categoria nesta obra (ou na empresa), para repetir. */
export function ultimaDaCategoria(base: BaseDados, obraId: string | null, categoriaId: string): Despesa | null {
  return base.despesas
    .filter((item) => item.obraId === obraId && item.categoriaId === categoriaId)
    .sort((a, b) => mesDaDespesa(b).localeCompare(mesDaDespesa(a)) || b.criadoEm.localeCompare(a.criadoEm))[0] ?? null
}

/** Já existe despesa desta categoria neste mês de referência? Serve para avisar antes de lançar em dobro. */
export function despesaDoMesNaCategoria(base: BaseDados, obraId: string | null, categoriaId: string, mes: string, ignorarId?: string): Despesa | null {
  return base.despesas.find((item) => item.obraId === obraId && item.categoriaId === categoriaId && mesDaDespesa(item) === mes && item.id !== ignorarId) ?? null
}

// ---------------------------------------------------------------- consulta

export type LinhaDeDespesa = { despesa: Despesa; grupoId: string; grupo: string; categoria: string; etapa: string }

/** Da obra, ou da empresa quando `obraId` é nulo. */
export function despesasDaObra(base: BaseDados, obraId: string | null): LinhaDeDespesa[] {
  return base.despesas.filter((item) => item.obraId === obraId).map((despesa) => {
    const categoria = base.categoriasDespesa.find((item) => item.id === despesa.categoriaId)
    const grupo = base.gruposDespesa.find((item) => item.id === categoria?.grupoId)
    return { despesa, grupoId: grupo?.id ?? '', grupo: grupo?.nome ?? '', categoria: categoria?.nome ?? '', etapa: base.etapas.find((item) => item.id === despesa.etapaId)?.nome ?? '' }
  }).sort((a, b) => b.despesa.data.localeCompare(a.despesa.data) || b.despesa.criadoEm.localeCompare(a.despesa.criadoEm))
}

export type FiltroDeDespesas = {
  comprovante: 'todos' | 'com' | 'sem'; busca: string; grupoId: string; categoriaId: string; etapaId: string; de: string; ate: string
  /** aaaa-mm, o mês de referência. Quando preenchido, vale no lugar de De e Até. */
  mes?: string
}

/** Os meses (aaaa-mm) que têm despesa, do mais antigo ao mais recente. */
export function mesesComDespesa(linhas: LinhaDeDespesa[]): string[] {
  return [...new Set(linhas.map((linha) => mesDaDespesa(linha.despesa)))].sort()
}

const semAcento = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')

export function filtrarDespesas(linhas: LinhaDeDespesa[], filtro: FiltroDeDespesas): LinhaDeDespesa[] {
  const palavras = semAcento(filtro.busca).split(/\s+/).filter(Boolean)
  return linhas.filter((linha) => {
    const tem = linha.despesa.anexos.length > 0
    if (filtro.comprovante === 'com' && !tem) return false
    if (filtro.comprovante === 'sem' && tem) return false
    if (filtro.grupoId && linha.grupoId !== filtro.grupoId) return false
    if (filtro.categoriaId && linha.despesa.categoriaId !== filtro.categoriaId) return false
    if (filtro.etapaId === 'geral' ? Boolean(linha.despesa.etapaId) : filtro.etapaId && linha.despesa.etapaId !== filtro.etapaId) return false
    if (filtro.mes) {
      if (mesDaDespesa(linha.despesa) !== filtro.mes) return false
    } else {
      if (filtro.de && linha.despesa.data < filtro.de) return false
      if (filtro.ate && linha.despesa.data > filtro.ate) return false
    }
    const texto = semAcento([linha.despesa.descricao, linha.despesa.recebedor, linha.despesa.observacao, linha.grupo, linha.categoria, linha.etapa].join(' '))
    return palavras.every((palavra) => texto.includes(palavra))
  })
}
