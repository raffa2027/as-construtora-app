import { nomeDaEmpresa } from '@/domain/aparencia'
import { comparativoDaObra, ROTULO_GASTO } from '@/domain/comparativo'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { documento, escaparHtml } from '@/domain/relatorioOrcamento'
import type { BaseDados, Obra } from '@/domain/tipos'

const percentual = (valor: number | null) => (valor === null ? '—' : `${valor.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)
const diferenca = (valor: number) => `${valor < 0 ? '−' : ''}${formatarMoeda(Math.abs(valor))}`

export const NOTA_DO_COMPARATIVO = 'Material, empreitadas e diárias. Material: o orçado é o do orçamento aprovado e o realizado é o que foi recebido para a etapa mais o que saiu do estoque, pelo preço médio. Empreitadas: o orçado é a previsão do orçamento, o contratado é o dos contratos aprovados e o realizado é o que já foi pago. Diárias: o orçado é o previsto no orçamento e o realizado são as despesas de diária já pagas na etapa. Mão de obra da SINAPI e itens próprios de equipamento e outros não entram.'

export function htmlDoComparativo(base: BaseDados, obra: Obra, emitidoEm: string): string {
  const c = comparativoDaObra(base, obra.id)
  const linhas = c.linhas.map((linha) => `<tr>
    <td>${escaparHtml(linha.etapa.nome)}<div class="fino">${escaparHtml(ROTULO_GASTO[linha.situacao])}</div>
      <div class="fino">Material ${formatarMoeda(linha.materialRealizado)} de ${formatarMoeda(linha.materialOrcado)} · Empreitadas: orçado ${formatarMoeda(linha.empreitadaOrcada)} · contratado ${formatarMoeda(linha.empreitadaContratada)} · pago ${formatarMoeda(linha.empreitadaPaga)} · Diárias ${formatarMoeda(linha.diariaPaga)} de ${formatarMoeda(linha.diariaOrcada)}</div></td>
    <td class="n">${formatarMoeda(linha.orcado)}</td><td class="n">${formatarMoeda(linha.realizado)}</td>
    <td class="n">${diferenca(linha.diferenca)}</td><td class="n">${percentual(linha.percentual)}</td></tr>`).join('')
  const corpo = `<h1>Orçado × realizado: ${escaparHtml(obra.nome)}</h1>
    <div class="sub">${escaparHtml(nomeDaEmpresa(base))} · emitido em ${formatarDataIso(emitidoEm)}</div>
    <div class="aviso">${escaparHtml(NOTA_DO_COMPARATIVO)}</div>
    <table><thead><tr><th>Etapa</th><th class="n">Orçado</th><th class="n">Realizado</th><th class="n">Diferença</th><th class="n">Gasto</th></tr></thead>
      <tbody>${linhas}<tr class="total"><td>Total da obra</td><td class="n">${formatarMoeda(c.orcado)}</td><td class="n">${formatarMoeda(c.realizado)}</td><td class="n">${diferenca(c.diferenca)}</td><td class="n">${percentual(c.percentual)}</td></tr></tbody></table>
    <p class="fino">Material comprado (pedidos aprovados): ${formatarMoeda(c.compras.total)} · pago ao fornecedor ${formatarMoeda(c.compras.pago)} · falta pagar ${formatarMoeda(c.compras.aPagar)}.</p>
    ${c.posObra > 0 ? `<p class="fino">Material de pós-obra (fora das etapas, sem orçamento): ${formatarMoeda(c.posObra)}.</p>` : ''}
    <p class="fino">Em estoque, ainda não usado em etapa: ${formatarMoeda(c.emEstoque)}. Orçamento total aprovado da obra, com mão de obra e empreitadas: ${formatarMoeda(c.orcamentoTotal)}.</p>`
  return documento(`Orçado x realizado - ${obra.nome}`, corpo)
}

export function textoDoComparativo(base: BaseDados, obra: Obra, emitidoEm: string): string {
  const c = comparativoDaObra(base, obra.id)
  const linhas = c.linhas.map((linha) => `${linha.etapa.nome}: orçado ${formatarMoeda(linha.orcado)} · realizado ${formatarMoeda(linha.realizado)} · diferença ${diferenca(linha.diferenca)} (${percentual(linha.percentual)}) — material ${formatarMoeda(linha.materialRealizado)}/${formatarMoeda(linha.materialOrcado)}, empreitadas: orçado ${formatarMoeda(linha.empreitadaOrcada)}, contratado ${formatarMoeda(linha.empreitadaContratada)}, pago ${formatarMoeda(linha.empreitadaPaga)}, diárias ${formatarMoeda(linha.diariaPaga)}/${formatarMoeda(linha.diariaOrcada)}`)
  return [
    `Orçado × realizado: ${obra.nome}`, `${nomeDaEmpresa(base)} · ${formatarDataIso(emitidoEm)}`, '', NOTA_DO_COMPARATIVO, '', ...linhas, '',
    `TOTAL: orçado ${formatarMoeda(c.orcado)} · realizado ${formatarMoeda(c.realizado)} · diferença ${diferenca(c.diferenca)} (${percentual(c.percentual)})`,
    `Material comprado: ${formatarMoeda(c.compras.total)} · pago ${formatarMoeda(c.compras.pago)} · falta pagar ${formatarMoeda(c.compras.aPagar)}`,
    ...(c.posObra > 0 ? [`Material de pós-obra (fora das etapas): ${formatarMoeda(c.posObra)}`] : []),
    `Em estoque, ainda não usado: ${formatarMoeda(c.emEstoque)}`,
  ].join('\n')
}
