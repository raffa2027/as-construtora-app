import { formatarDataIso, formatarMoeda, formatarNumero } from '@/domain/datas'
import { fluxoFinanceiro, totaisDoFluxo } from '@/domain/fluxo'
import { escaparHtml } from '@/domain/relatorioOrcamento'
import { resultadoDaObra } from '@/domain/resultado'
import { resumoDeDespesas } from '@/domain/resumoDespesas'
import { situacaoDaVenda } from '@/domain/vendas'
import type { BaseDados } from '@/domain/tipos'

const moeda = (valor: number) => formatarMoeda(valor).replace(/ /g, ' ')
const sinal = (valor: number) => `${valor < 0 ? '− ' : ''}${moeda(Math.abs(valor))}`
const corDe = (valor: number) => (valor < 0 ? '#8C2F2F' : '#1B5E20')
const NOME_DA_SITUACAO = { livre: 'Livre', reservada: 'Reservada', em_andamento: 'Em andamento', concluida: 'Concluída' } as const

const ESTILO = `@page { size: A4; margin: 14mm; }
body { font-family: Helvetica, Arial, sans-serif; font-size: 9.5pt; color: #1A1A1A; }
h1 { font-size: 17pt; margin: 0 0 2pt; } h2 { font-size: 12pt; margin: 14pt 0 5pt; border-bottom: 1px solid #1A1A1A; padding-bottom: 2pt; }
table { width: 100%; border-collapse: collapse; } td, th { padding: 3.5pt 5pt; border-bottom: 1px solid #D0D0D0; vertical-align: top; text-align: left; }
th { background: #F2F2F2; font-size: 8.5pt; } .d { text-align: right; white-space: nowrap; } .i { padding-left: 16pt; } tr.g td { font-weight: 700; background: #F7F7F7; } tr.sub td { font-weight: 700; border-top: 1px solid #1A1A1A; } tr.total td { font-weight: 700; font-size: 11pt; background: #E8E8E8; border-top: 2px solid #1A1A1A; }
small { color: #4A4A4A; font-size: 7.5pt; } .grande { font-size: 24pt; font-weight: 700; } .cx { border: 1px solid #D0D0D0; border-radius: 6pt; padding: 8pt 10pt; margin: 6pt 0; } .nota { margin-top: 5pt; color: #4A4A4A; }
tr { page-break-inside: avoid; }`

/** O relatório de resultado da obra em HTML, para virar PDF. Nulo quando o resultado ainda não está pronto. */
export function resultadoEmHtml(base: BaseDados, obraId: string, comTerreno: boolean, hoje: string): string | null {
  const obra = base.obras.find((item) => item.id === obraId)
  const resultado = resultadoDaObra(base, obraId, comTerreno)
  const outro = resultadoDaObra(base, obraId, !comTerreno)
  if (!obra || !resultado.pronto || !outro.pronto) return null
  const t = resultado.totais
  const comT = comTerreno ? resultado : outro
  const semT = comTerreno ? outro : resultado
  const linha = (rotulo: string, valor: string, cor = '#000', forte = false) =>
    `<tr><td>${rotulo}</td><td class="d" style="color:${cor};${forte ? 'font-weight:700;font-size:13pt' : ''}">${valor}</td></tr>`

  const unidades = resultado.unidades.map((u) => {
    const venda = base.vendasUnidade.find((v) => v.unidadeId === u.unidadeId && !v.desistiuEm)
    const situacao = venda ? NOME_DA_SITUACAO[situacaoDaVenda(venda)] : 'Sem venda'
    return `<tr><td>${escaparHtml(u.titulo)}</td><td>${formatarNumero(u.area)} m²</td><td>${situacao}</td><td class="d">${moeda(u.receitaCaixa + u.receitaExtra)}</td>`
      + `<td class="d">${moeda(u.imposto)}<br/><small>${escaparHtml(u.rotuloDoImposto)}</small></td><td class="d">${moeda(u.custoDaObra)}</td>`
      + `<td class="d">${comTerreno ? moeda(u.terreno) : '—'}</td><td class="d">${moeda(u.custosDaVenda)}</td>`
      + `<td class="d" style="color:${corDe(u.resultado)};font-weight:700">${sinal(u.resultado)}<br/><small>${u.margem !== null ? `${formatarNumero(u.margem)}%` : '—'}</small></td></tr>`
  }).join('')

  const vendas = base.vendasUnidade.filter((v) => v.obraId === obraId && !v.desistiuEm).map((v) => {
    const unidade = base.unidades.find((item) => item.id === v.unidadeId)
    const extra = v.extraDoCliente
    const baixadas = extra ? extra.parcelas.filter((p) => p.baixa).length : 0
    const recebidas = extra ? extra.parcelas.filter((p) => p.recebidaEm).length : 0
    const caixa = v.recebidoEm ? `Recebida em ${formatarDataIso(v.recebidoEm)}` : v.valorCaixa ? 'Prevista' : '—'
    return `<tr><td>Apto ${escaparHtml(unidade?.numero ?? '')}</td><td>${escaparHtml(v.cliente?.nome ?? v.interessado ?? '—')}</td><td class="d">${v.valorCaixa ? moeda(v.valorCaixa) : '—'}</td><td>${caixa}</td>`
      + `<td class="d">${extra ? `${moeda(extra.valor)}<br/><small>${recebidas} recebidas${baixadas ? `, ${baixadas} baixada${baixadas > 1 ? 's' : ''}` : ''}</small>` : '—'}</td></tr>`
  }).join('')

  const resumo = resumoDeDespesas(base, obraId, '')
  const grupos = resumo.grupos.map((g) => `<tr class="g"><td colspan="2">${escaparHtml(g.nome)}</td></tr>`
    + g.categorias.map((c) => `<tr><td class="i">${escaparHtml(c.nome)}</td><td class="d">${moeda(c.pago + c.aPagar)}${c.aPagar > 0 ? ` <small>(a pagar ${moeda(c.aPagar)})</small>` : ''}</td></tr>`).join('') + `<tr class="sub"><td>Subtotal · ${escaparHtml(g.nome)}</td><td class="d">${moeda(g.pago + g.aPagar)}</td></tr>`).join('')

  const porEtapaLista = base.etapas.filter((e) => e.obraId === obraId)
    .map((e) => ({ nome: e.nome, total: base.despesas.filter((d) => d.obraId === obraId && !d.unidadeId && d.etapaId === e.id).reduce((soma, d) => soma + d.valor, 0) }))
    .filter((item) => item.total > 0)
  const totalDasEtapas = porEtapaLista.reduce((soma, item) => soma + item.total, 0)
  const porEtapa = porEtapaLista.map((item) => `<tr><td>${escaparHtml(item.nome)}</td><td class="d">${moeda(item.total)}</td></tr>`).join('')

  const fluxo = totaisDoFluxo(fluxoFinanceiro(base, hoje).filter((item) => item.obraId === obraId))
  const local = [obra.cidade, obra.uf].filter(Boolean).join('-')

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><style>${ESTILO}</style></head><body>
<h1>Resultado da obra</h1>
<div>${escaparHtml(obra.nome)}${local ? ` · ${escaparHtml(local)}` : ''} · obra concluída · posição em ${formatarDataIso(hoje)}</div>
<div class="cx"><div>Resultado da obra, ${comTerreno ? 'com' : 'sem'} terreno</div><div class="grande" style="color:${corDe(t.resultado)}">${sinal(t.resultado)}</div>
<div>${t.margem !== null ? `Margem de ${formatarNumero(t.margem)}% sobre a receita · ` : ''}${t.unidadesVendidas} de ${t.unidades} apartamentos vendidos · com terreno: <b style="color:${corDe(comT.totais.resultado)}">${sinal(comT.totais.resultado)}</b> · sem terreno: <b style="color:${corDe(semT.totais.resultado)}">${sinal(semT.totais.resultado)}</b></div></div>
<h2>Resumo</h2><table>
${linha('Receita do valor da Caixa (contratado)', moeda(t.receitaCaixa))}
${linha('Valor extra combinado com os clientes (sem imposto)', moeda(t.receitaExtra))}
${t.perdaComInadimplencia > 0 ? linha('Baixado sem pagamento (não entra na receita)', moeda(t.perdaComInadimplencia), '#8C2F2F') : ''}
${linha('Imposto sobre o valor da Caixa', `− ${moeda(t.imposto)}`)}
${linha('Custo da obra (dividido pela área privativa)', `− ${moeda(t.custoDaObra)}`)}
${comTerreno ? linha('Terreno e taxas da compra', `− ${moeda(t.terreno)}`) : ''}
${linha('Custos das vendas (ITBI, cartório, Caixa, comissões)', `− ${moeda(t.custosDaVenda)}`)}
${linha('Resultado', sinal(t.resultado), corDe(t.resultado), true)}
</table>
<div class="nota">Já recebido da receita: ${moeda(t.recebido)}. Contas da obra ainda a pagar, já contadas nos custos: ${moeda(t.aPagar)}.</div>
<h2>Resultado por apartamento</h2><table><tr><th>Apto</th><th>Área</th><th>Venda</th><th class="d">Receita</th><th class="d">Imposto</th><th class="d">Obra</th><th class="d">Terreno</th><th class="d">Custos venda</th><th class="d">Resultado</th></tr>${unidades}</table>
<div class="nota">Os apartamentos sem receita recebem a parte do custo da obra pela área, por isso podem aparecer negativos.</div>
<h2>Vendas</h2><table><tr><th>Apto</th><th>Comprador</th><th class="d">Caixa</th><th>Situação da Caixa</th><th class="d">Valor extra</th></tr>${vendas}</table>
<h2>Custos da obra por categoria</h2><table>${grupos}<tr class="total"><td>Total geral da obra</td><td class="d">${moeda(resumo.pago + resumo.aPagar)}</td></tr></table>
<div class="nota">Pago: ${moeda(resumo.pago)} · a pagar: ${moeda(resumo.aPagar)}. Inclui o terreno e os custos das vendas.</div>
<h2>Custos da obra por etapa</h2><table>${porEtapa}<tr class="sub"><td>Total das etapas</td><td class="d">${moeda(totalDasEtapas)}</td></tr></table>
<div class="nota">Despesas ligadas a cada etapa. O terreno e as taxas de venda não pertencem a uma etapa da obra.</div>
<h2>A pagar e a receber em ${formatarDataIso(hoje)}</h2><table>
${linha('A receber (parcelas em aberto)', moeda(fluxo.receber.aReceber))}${linha('A receber, previsto sem data (Caixa)', moeda(fluxo.receber.previsto))}
${linha('A pagar (contas em aberto)', moeda(fluxo.pagar.aReceber))}${linha('A pagar, previsto sem data (comissão)', moeda(fluxo.pagar.previsto))}
</table></body></html>`
}
