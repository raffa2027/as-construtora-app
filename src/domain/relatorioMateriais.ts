import { formatarDataIso, formatarNumero } from '@/domain/datas'
import { LOGO_PDF } from '@/domain/logoPdf'
import { materiaisPorTipo, precoMedio, textoDaQuantidade } from '@/domain/materiaisPorTipo'
import { escaparHtml } from '@/domain/relatorioOrcamento'
import { ESTILO } from '@/domain/relatorioResultado'
import type { BaseDados } from '@/domain/tipos'

/** O relatório de materiais por tipo em HTML, para virar PDF. Valores em reais. */
export function materiaisEmHtml(base: BaseDados, obraId: string, hoje: string): string | null {
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return null
  const { tipos, avulso, total } = materiaisPorTipo(base, obraId)
  const linhas = tipos.map((tipo) => {
    const unica = tipo.quantidades.length === 1 ? tipo.quantidades[0]! : null
    return `<tr class="g"><td>${escaparHtml(tipo.nome)}</td><td class="d">${tipo.quantidades.map((q) => escaparHtml(textoDaQuantidade(q.quantidade, q.unidade))).join('<br/>')}</td><td class="d">${formatarNumero(tipo.valor)}</td><td class="d">${unica ? formatarNumero(precoMedio(unica.valor, unica.quantidade)) : '—'}</td></tr>`
      + tipo.materiais.map((m) => `<tr><td class="i">${escaparHtml(m.nome)}</td><td class="d">${escaparHtml(textoDaQuantidade(m.quantidade, m.unidade))}</td><td class="d">${formatarNumero(m.valor)}</td><td class="d">${formatarNumero(precoMedio(m.valor, m.quantidade))}</td></tr>`).join('')
  }).join('')
  const semDetalhe = avulso.valor > 0 ? `<tr class="g"><td>Sem detalhamento (material avulso)</td><td class="d">—</td><td class="d">${formatarNumero(avulso.valor)}</td><td class="d">—</td></tr>` : ''
  const barras = [...tipos].sort((a, b) => b.valor - a.valor)
  const maior = barras[0]?.valor ?? 0
  const grafico = maior > 0 ? `<div style="page-break-inside:avoid"><h2>Onde foi o dinheiro</h2><table>${barras.map((tipo) => `<tr><td style="width:30%">${escaparHtml(tipo.nome)}</td><td><div style="background:#2F5D8A;height:11pt;width:${(tipo.valor / maior) * 100}%"></div></td><td class="d" style="width:80pt">${formatarNumero(tipo.valor)}</td></tr>`).join('')}</table></div>` : ''
  const local = [obra.cidade, obra.uf].filter(Boolean).join('-')

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><style>${ESTILO}</style></head><body>
<table style="margin-bottom:6pt"><tr><td style="border:0;padding:0;width:50%"><img src="${LOGO_PDF}" alt="A&amp;S Construtora" style="height:46pt;display:block"/></td>
<td style="border:0;padding:0;text-align:right;vertical-align:bottom"><h1>Materiais por tipo</h1></td></tr></table>
<div>${escaparHtml(obra.nome)}${local ? ` · ${escaparHtml(local)}` : ''} · material recebido até ${formatarDataIso(hoje)} · valores em R$</div>
<h2>Quantidade e gasto por tipo</h2>
${linhas || semDetalhe ? `<table><tr><th>Tipo e material</th><th class="d">Quantidade</th><th class="d">Gasto</th><th class="d">Preço médio</th></tr>${linhas}${semDetalhe}<tr class="total"><td>Total</td><td></td><td class="d">${formatarNumero(total)}</td><td></td></tr></table>` : '<div class="nota">Nenhum material recebido nesta obra.</div>'}
<div class="nota">Conta o material recebido, no preço do pedido com o desconto, e a sobra transferida de outra obra. Unidades diferentes não se somam.</div>
${grafico}</body></html>`
}
