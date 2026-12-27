import { categoriasParaLancar, podeGerirCategorias } from '@/domain/categoriasDespesa'
import { tituloDaDespesa, somarMeses } from '@/domain/despesas'
import type { Resultado } from '@/domain/operacoes'
import { dataValida } from '@/domain/recebimentos'
import type { BaseDados, ContaRecorrente, Despesa, Relogio } from '@/domain/tipos'

/**
 * Conta recorrente: o administrador cadastra uma vez (contabilidade, aluguel, mensalidade) e o app cria a conta a pagar de cada mês.
 * Só vira recorrente o que for cadastrado aqui; luz e água, que mudam de valor, continuam lançadas à mão.
 */

export const SO_ADMIN_RECORRENTE = 'Só o administrador cadastra contas recorrentes.'
const MESES_PARA_TRAS = 12

const arredondar = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100
export const podeGerirContasRecorrentes = podeGerirCategorias

export type EntradaContaRecorrente = {
  id?: string | null
  /** Null: despesa da empresa. */
  obraId: string | null
  /** Sem obra: a empresa dona da conta. */
  empresaId?: string
  categoriaId: string
  detalhe: string
  valor: number
  /** Ao cadastrar: a data do primeiro vencimento. O dia dela vira o dia de todos os meses. */
  primeiroVencimento?: string
  /** Ao editar: o dia do mês (1 a 31). */
  dia?: number
}

/** O vencimento no mês, com o dia ajustado ao último dia quando o mês é mais curto (dia 31 em abril vira 30). */
export function vencimentoNoMes(mes: string, dia: number): string {
  const [ano, numero] = mes.split('-').map(Number)
  const ultimo = new Date(Date.UTC(ano, numero, 0)).getUTCDate()
  return `${mes}-${String(Math.min(dia, ultimo)).padStart(2, '0')}`
}

export function salvarContaRecorrente(base: BaseDados, autorId: string, entrada: EntradaContaRecorrente, hoje: string, relogio: Relogio): Resultado {
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!autor || !podeGerirContasRecorrentes(base, autorId)) return { ok: false, erro: SO_ADMIN_RECORRENTE }
  const atual = entrada.id ? base.contasRecorrentes.find((item) => item.id === entrada.id) : null
  if (entrada.id && !atual) return { ok: false, erro: 'Conta recorrente não encontrada.' }
  const erros: Record<string, string> = {}
  if (entrada.obraId && !base.obras.some((item) => item.id === entrada.obraId)) erros.obraId = 'Escolha uma obra da lista.'
  const permitidas = categoriasParaLancar(base, entrada.obraId ? 'obra' : 'empresa').some((item) => item.categoria.id === entrada.categoriaId)
  if (!entrada.categoriaId) erros.categoriaId = 'Escolha a categoria da despesa.'
  else if (!permitidas && entrada.categoriaId !== atual?.categoriaId) erros.categoriaId = 'Escolha uma categoria da lista.'
  if (!Number.isFinite(entrada.valor) || !(entrada.valor > 0)) erros.valor = 'Informe o valor mensal.'
  let dia = entrada.dia ?? atual?.dia ?? 0
  let inicio = atual?.inicio ?? ''
  if (!atual) {
    if (!entrada.primeiroVencimento || !dataValida(entrada.primeiroVencimento)) erros.primeiroVencimento = 'Informe a data do primeiro vencimento.'
    else {
      dia = Number(entrada.primeiroVencimento.slice(8, 10))
      inicio = entrada.primeiroVencimento.slice(0, 7)
      if (inicio < somarMeses(hoje.slice(0, 7), -MESES_PARA_TRAS)) erros.primeiroVencimento = `O primeiro vencimento pode ser de no máximo ${MESES_PARA_TRAS} meses atrás.`
    }
  } else if (!Number.isInteger(dia) || dia < 1 || dia > 31) erros.dia = 'O dia do vencimento vai de 1 a 31.'
  const primeiro = Object.values(erros)[0]
  if (primeiro) return { ok: false, erro: primeiro, erros }
  const detalhe = entrada.detalhe.trim().replace(/\s+/g, ' ')
  const dona = !entrada.obraId && entrada.empresaId ? { empresaId: entrada.empresaId } : {}
  if (atual) {
    const { empresaId: _antes, ...semDona } = atual
    const nova: ContaRecorrente = { ...(entrada.obraId || entrada.empresaId ? semDona : atual), ...dona, obraId: entrada.obraId, categoriaId: entrada.categoriaId, detalhe, valor: arredondar(entrada.valor), dia }
    return { ok: true, id: nova.id, base: { ...base, contasRecorrentes: base.contasRecorrentes.map((item) => (item.id === nova.id ? nova : item)) } }
  }
  const nova: ContaRecorrente = {
    id: relogio.novoId(), ...dona, obraId: entrada.obraId, categoriaId: entrada.categoriaId, detalhe, valor: arredondar(entrada.valor), dia, inicio, ativa: true,
    criadaEm: relogio.agora(), criadaPorId: autor.id, criadaPorNome: autor.nome,
  }
  return { ok: true, id: nova.id, base: { ...base, contasRecorrentes: [...base.contasRecorrentes, nova] } }
}

/** Pausa ou retoma. Pausada, não cria conta nos meses seguintes; ao retomar, só cria a partir do mês atual. */
export function definirContaRecorrenteAtiva(base: BaseDados, autorId: string, id: string, ativa: boolean, hoje: string): Resultado {
  if (!podeGerirContasRecorrentes(base, autorId)) return { ok: false, erro: SO_ADMIN_RECORRENTE }
  const atual = base.contasRecorrentes.find((item) => item.id === id)
  if (!atual) return { ok: false, erro: 'Conta recorrente não encontrada.' }
  const nova: ContaRecorrente = { ...atual, ativa, ...(ativa ? { geradaAte: maiorMes(atual.geradaAte, somarMeses(hoje.slice(0, 7), -1)) } : {}) }
  return { ok: true, id, base: { ...base, contasRecorrentes: base.contasRecorrentes.map((item) => (item.id === id ? nova : item)) } }
}

const maiorMes = (a: string | undefined, b: string) => (a && a > b ? a : b)

/** Apaga o cadastro. As contas a pagar que ele já criou continuam. */
export function excluirContaRecorrente(base: BaseDados, autorId: string, id: string): Resultado {
  if (!podeGerirContasRecorrentes(base, autorId)) return { ok: false, erro: SO_ADMIN_RECORRENTE }
  if (!base.contasRecorrentes.some((item) => item.id === id)) return { ok: false, erro: 'Conta recorrente não encontrada.' }
  return { ok: true, base: { ...base, contasRecorrentes: base.contasRecorrentes.filter((item) => item.id !== id) } }
}

/**
 * Cria as contas a pagar dos meses que faltam, até o mês que vem. Cada conta tem um número fixo (cadastro + mês), então dois aparelhos
 * gerando ao mesmo tempo não duplicam. Mês já gerado não volta, mesmo que a conta tenha sido excluída.
 */
export function gerarContasRecorrentes(base: BaseDados, hoje: string, autor: { id: string; nome: string }, agora: string): { base: BaseDados; criadas: number } {
  const limite = somarMeses(hoje.slice(0, 7), 1)
  const novas: Despesa[] = []
  const atualizadas = new Map<string, ContaRecorrente>()
  for (const conta of base.contasRecorrentes) {
    if (!conta.ativa) continue
    const categoria = base.categoriasDespesa.find((item) => item.id === conta.categoriaId)
    if (!categoria) continue
    let mes = conta.geradaAte ? somarMeses(conta.geradaAte, 1) : conta.inicio
    if (mes < conta.inicio) mes = conta.inicio
    let ultimo = conta.geradaAte
    for (; mes <= limite; mes = somarMeses(mes, 1)) {
      ultimo = mes
      const id = `rec-${conta.id}-${mes}`
      if (base.despesas.some((item) => item.id === id)) continue
      const vencimento = vencimentoNoMes(mes, conta.dia)
      novas.push({
        id, obraId: conta.obraId, ...(base.obras.some((item) => item.id === conta.obraId && item.speBaixadaEm) ? { daMatriz: true } : {}), ...(conta.empresaId ? { empresaId: conta.empresaId } : {}), categoriaId: conta.categoriaId, detalhe: conta.detalhe, valor: conta.valor,
        descricao: tituloDaDespesa(categoria.nome, mes, conta.detalhe), data: vencimento, mesReferencia: mes,
        situacao: 'a_pagar', vencimento, recebedor: '', etapaId: null, observacao: '', anexos: [], recorrenciaId: conta.id,
        criadoEm: agora, criadoPorId: autor.id, criadoPorNome: `${autor.nome} (conta recorrente)`,
      })
    }
    if (ultimo !== conta.geradaAte) atualizadas.set(conta.id, { ...conta, geradaAte: ultimo })
  }
  if (atualizadas.size === 0) return { base, criadas: 0 }
  return { base: { ...base, despesas: [...base.despesas, ...novas], contasRecorrentes: base.contasRecorrentes.map((item) => atualizadas.get(item.id) ?? item) }, criadas: novas.length }
}
