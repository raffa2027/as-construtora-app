import { gruposOrdenados } from '@/domain/categoriasDespesa'
import { formatarDataIso, formatarMoeda, formatarNumero } from '@/domain/datas'
import { contaAPagar, mesDaDespesa, nomeDoMes } from '@/domain/despesas'
import { parcelasDoContrato } from '@/domain/empreitadas'
import { lancamentosDaEquipe, parcelasDoContratoServico, saldosDosContratosDeServico, SEPARADOR } from '@/domain/equipeTecnica'
import { lancamentosDeMaterial } from '@/domain/pagamentosCompra'
import { gruposDePedidos, itensComDesconto } from '@/domain/pedidos'
import { documento, escaparHtml } from '@/domain/relatorioOrcamento'
import type { BaseDados, RecebimentoCompra, EntradaDeEstoque } from '@/domain/tipos'

/**
 * Resumo do que foi gasto por grupo e categoria, de uma obra ou da empresa. Soma três fontes:
 * as despesas lançadas à mão (pelo mês de referência), a mão de obra paga nas empreitadas e na equipe técnica, com as gratificações (pelo mês do pagamento) e o material
 * recebido (pelo mês da entrega, no valor do pedido com o desconto rateado). As contas a pagar entram numa coluna à parte.
 */

export const ID_CATEGORIA_EMPREITADAS = 'cat-empreitadas'
export const ID_CATEGORIA_MATERIAL = 'cat-pedidos-de-compra'

const arredondar = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100

/** Quanto vale uma entrega de material: quantidade × preço líquido do pedido. Registros antigos, sem o preço guardado, usam o pedido vigente. */
export function valorDaEntrega(base: BaseDados, entrega: RecebimentoCompra): number {
  const vigente = gruposDePedidos(base, entrega.obraId).find((grupo) => grupo.numero === entrega.numeroPedido)?.vigente ?? null
  const rateio = vigente ? itensComDesconto(vigente) : []
  return arredondar(entrega.itens.reduce((soma, linha) => soma + linha.quantidade * (linha.precoLiquido ?? rateio.find((item) => item.item.id === linha.itemId)?.precoLiquido ?? 0), 0))
}

export type Lancamento = { posObra?: boolean; daMatriz?: boolean; categoriaId: string; valor: number; mes: string; aPagar: boolean; /** Nome da linha, quando ela não é uma categoria do cadastro (gratificação de uma pessoa). */ nome?: string }

const valorDaTransferencia = (entrada: EntradaDeEstoque) => arredondar(entrada.quantidade * (entrada.valorUnitario ?? 0))

/** Transferências aprovadas da obra, por data. `mes` em branco é o acumulado. */
export function transferenciasDaObra(base: BaseDados, obraId: string, mes: string): EntradaDeEstoque[] {
  return (base.entradasEstoque ?? [])
    .filter((item) => item.obraId === obraId && item.situacao === 'aprovada' && (!mes || item.data.startsWith(mes)))
    .sort((a, b) => a.data.localeCompare(b.data))
}

/** A lista que explica a linha "Transferência de estoque" nos PDFs. Vazia quando não houve nenhuma. */
export function tabelaDeTransferencias(base: BaseDados, obraId: string, mes: string): string {
  const lista = transferenciasDaObra(base, obraId, mes)
  if (lista.length === 0) return ''
  const linhas = lista.map((item) => `<tr><td>${formatarDataIso(item.data)}</td><td>${escaparHtml(item.nome)}</td><td>${escaparHtml(item.origem)}</td><td class="n d">${formatarNumero(item.quantidade)} ${escaparHtml(item.unidade.toLowerCase())}</td><td class="n d">${formatarMoeda(valorDaTransferencia(item))}</td></tr>`).join('')
  return `<h2>Transferência de estoque</h2><table><tr><th>Data</th><th>Material</th><th>Veio da obra</th><th class="n d">Quantidade</th><th class="n d">Valor</th></tr>${linhas}</table>`
}

export function lancamentosDoResumo(base: BaseDados, obraId: string | null): Lancamento[] {
  const lista: Lancamento[] = base.despesas
    .filter((item) => item.obraId === obraId)
    .map((item) => ({ categoriaId: item.categoriaId, valor: item.valor, mes: mesDaDespesa(item), aPagar: contaAPagar(item), ...(item.posObra ? { posObra: true } : {}), ...(item.daMatriz ? { daMatriz: true } : {}) }))
  if (obraId) {
    for (const pagamento of base.pagamentosEmpreitada.filter((item) => item.obraId === obraId)) {
      lista.push({ categoriaId: ID_CATEGORIA_EMPREITADAS, valor: pagamento.valor, mes: pagamento.data.slice(0, 7), aPagar: false })
    }
    for (const item of lancamentosDaEquipe(base, obraId)) lista.push({ ...item, aPagar: false })
    // O contratado e ainda não pago também é custo da obra: entra como a pagar até a baixa.
    for (const contrato of base.contratosEmpreitada.filter((item) => item.obraId === obraId && item.situacao === 'aprovado')) {
      const pago = base.pagamentosEmpreitada.filter((item) => item.contratoId === contrato.id).reduce((total, item) => total + item.valor, 0)
      for (const item of dividirSaldo(contrato.valor - pago, parcelasDoContrato(base, contrato, '2000-01-01'), contrato.dataFim || contrato.data)) lista.push({ categoriaId: ID_CATEGORIA_EMPREITADAS, ...item, aPagar: true })
    }
    for (const { contrato, categoriaId, saldo } of saldosDosContratosDeServico(base, obraId)) {
      for (const item of dividirSaldo(saldo, parcelasDoContratoServico(contrato, '2000-01-01'), contrato.fim)) lista.push({ categoriaId, ...item, aPagar: true })
    }
    for (const item of lancamentosDeMaterial(base, obraId)) lista.push({ categoriaId: ID_CATEGORIA_MATERIAL, ...item })
    // Sobra vinda de outra obra já é custo de material desta, numa linha própria do mesmo grupo.
    for (const entrada of transferenciasDaObra(base, obraId, '')) {
      lista.push({ categoriaId: `${ID_CATEGORIA_MATERIAL}${SEPARADOR}transferencia`, nome: 'Transferência de estoque', valor: valorDaTransferencia(entrada), mes: entrada.data.slice(0, 7), aPagar: false })
    }
  }
  return lista.filter((item) => item.valor > 0)
}

/** O que falta pagar de um contrato, pelo mês de cada parcela em aberto; o que sobrar das parcelas, pelo fim do contrato. */
function dividirSaldo(saldo: number, parcelas: { parcela: { data: string }; falta: number }[], fim: string): { valor: number; mes: string }[] {
  const lista: { valor: number; mes: string }[] = []
  let restante = Math.round(saldo * 100) / 100
  for (const linha of parcelas) {
    const valor = Math.min(restante, linha.falta)
    if (valor <= 0.004) continue
    restante = Math.round((restante - valor) * 100) / 100
    lista.push({ valor, mes: (linha.parcela.data || fim).slice(0, 7) })
  }
  if (restante > 0.004) lista.push({ valor: restante, mes: fim.slice(0, 7) })
  return lista
}

export type LinhaDoResumo = { categoriaId: string; nome: string; pago: number; aPagar: number }
export type GrupoDoResumo = { grupoId: string; nome: string; pago: number; aPagar: number; categorias: LinhaDoResumo[] }
/** `posObra`: o que já está contado nos grupos e foi lançado depois da conclusão da obra. */
export type ResumoDeDespesas = { grupos: GrupoDoResumo[]; pago: number; aPagar: number; meses: string[]; posObra: { pago: number; aPagar: number } }

/** `mes` em branco é o acumulado. Só aparecem grupos e categorias com valor. */
export function resumoDeDespesas(base: BaseDados, obraId: string | null, mes: string): ResumoDeDespesas {
  const todos = lancamentosDoResumo(base, obraId)
  const meses = [...new Set(todos.map((item) => item.mes))].sort()
  const doMes = mes ? todos.filter((item) => item.mes === mes) : todos
  const porCategoria = new Map<string, { pago: number; aPagar: number }>()
  const nomes = new Map<string, string>()
  for (const item of doMes) {
    if (item.nome) nomes.set(item.categoriaId, item.nome)
    const atual = porCategoria.get(item.categoriaId) ?? { pago: 0, aPagar: 0 }
    if (item.aPagar) atual.aPagar += item.valor
    else atual.pago += item.valor
    porCategoria.set(item.categoriaId, atual)
  }
  const grupos: GrupoDoResumo[] = []
  const semGrupo: LinhaDoResumo[] = []
  for (const grupo of gruposOrdenados(base)) {
    // Linhas por pessoa (gratificações) ficam no grupo da categoria de base.
    const doCadastro = base.categoriasDespesa.filter((item) => item.grupoId === grupo.id)
    const linhasDe = (id: string, nome: string) => ({ categoriaId: id, nome, pago: arredondar(porCategoria.get(id)!.pago), aPagar: arredondar(porCategoria.get(id)!.aPagar) })
    const categorias = [
      ...doCadastro.filter((item) => porCategoria.has(item.id)).map((item) => linhasDe(item.id, item.nome)),
      ...[...porCategoria.keys()].filter((id) => id.includes(SEPARADOR) && doCadastro.some((item) => item.id === id.split(SEPARADOR)[0])).map((id) => linhasDe(id, nomes.get(id) ?? 'Gratificação')),
    ].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    if (categorias.length > 0) {
      grupos.push({ grupoId: grupo.id, nome: grupo.nome, pago: arredondar(categorias.reduce((s, c) => s + c.pago, 0)), aPagar: arredondar(categorias.reduce((s, c) => s + c.aPagar, 0)), categorias })
    }
  }
  // Valor numa categoria que não existe mais no cadastro não some: vai para "Sem categoria".
  const conhecidas = new Set(base.categoriasDespesa.map((item) => item.id))
  for (const [categoriaId, valores] of porCategoria) {
    if (!conhecidas.has(categoriaId.split(SEPARADOR)[0]!)) semGrupo.push({ categoriaId, nome: 'Categoria removida', pago: arredondar(valores.pago), aPagar: arredondar(valores.aPagar) })
  }
  if (semGrupo.length > 0) {
    grupos.push({ grupoId: 'sem-grupo', nome: 'Sem categoria', pago: arredondar(semGrupo.reduce((s, c) => s + c.pago, 0)), aPagar: arredondar(semGrupo.reduce((s, c) => s + c.aPagar, 0)), categorias: semGrupo })
  }
  const doPosObra = doMes.filter((item) => item.posObra)
  return {
    grupos, meses, pago: arredondar(grupos.reduce((s, g) => s + g.pago, 0)), aPagar: arredondar(grupos.reduce((s, g) => s + g.aPagar, 0)),
    posObra: { pago: arredondar(doPosObra.filter((item) => !item.aPagar).reduce((s, item) => s + item.valor, 0)), aPagar: arredondar(doPosObra.filter((item) => item.aPagar).reduce((s, item) => s + item.valor, 0)) },
  }
}

/** O relatório em HTML, para o PDF e a impressão. */
export function htmlDoResumo(base: BaseDados, obraId: string | null, mes: string, hoje: string): string {
  const resumo = resumoDeDespesas(base, obraId, mes)
  const obra = obraId ? base.obras.find((item) => item.id === obraId) : null
  const titulo = obra ? `Resumo de despesas · ${obra.nome}` : 'Despesas administrativas'
  const periodo = mes ? `Mês: ${nomeDoMes(mes)}` : resumo.meses.length > 0 ? `Acumulado: ${nomeDoMes(resumo.meses[0]!)} a ${nomeDoMes(resumo.meses.at(-1)!)}` : 'Acumulado'
  const comAPagar = resumo.aPagar > 0
  const colunas = comAPagar ? '<th class="n">Pago</th><th class="n">A pagar</th>' : '<th class="n">Pago</th>'
  const celulas = (pago: number, aPagar: number) => (comAPagar ? `<td class="n">${formatarMoeda(pago)}</td><td class="n">${formatarMoeda(aPagar)}</td>` : `<td class="n">${formatarMoeda(pago)}</td>`)
  const blocos = resumo.grupos.map((grupo) => `
    <h2>${escaparHtml(grupo.nome)}</h2>
    <table><tr><th>Categoria</th>${colunas}</tr>
      ${grupo.categorias.map((categoria) => `<tr><td>${escaparHtml(categoria.nome)}</td>${celulas(categoria.pago, categoria.aPagar)}</tr>`).join('')}
      <tr class="total"><td>Total do grupo</td>${celulas(grupo.pago, grupo.aPagar)}</tr>
    </table>`).join('')
  const corpo = `
    <h1>${escaparHtml(titulo)}</h1>
    <div class="sub">${escaparHtml(periodo)} · emitido em ${hoje.split('-').reverse().join('/')}</div>
    <div class="aviso">Despesas lançadas pelo mês de referência. Mão de obra paga pelo mês do pagamento; a que falta pagar, pelo mês previsto. Material pelo mês da entrega, no valor do pedido com o desconto. ${comAPagar ? 'Contas a pagar aparecem na coluna "A pagar" e não entram no total pago.' : ''}</div>
    ${resumo.grupos.length === 0 ? '<p>Nenhuma despesa neste período.</p>' : blocos}
    ${obraId ? tabelaDeTransferencias(base, obraId, mes) : ''}
    <h2>Total geral</h2>
    <table><tr><th></th>${colunas}</tr><tr class="total"><td>Total</td>${celulas(resumo.pago, resumo.aPagar)}</tr>${resumo.posObra.pago + resumo.posObra.aPagar > 0 ? `<tr><td>Dos quais, gastos pós-obra (lançados depois da conclusão)</td>${celulas(resumo.posObra.pago, resumo.posObra.aPagar)}</tr>` : ''}</table>`
  return documento(base, titulo, corpo)
}
