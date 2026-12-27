import { custosPorEtapa, comparativoDaObra } from '@/domain/comparativo'
import { formatarDataIso, formatarMoeda, formatarNumero } from '@/domain/datas'
import { LOGO_PDF } from '@/domain/logoPdf'
import { contratosNoFluxo, fluxoFinanceiro, totaisDoFluxo } from '@/domain/fluxo'
import { escaparHtml } from '@/domain/relatorioOrcamento'
import { gruposDePedidos, itensComDesconto, nomeDaPessoa, tituloDoPedido } from '@/domain/pedidos'
import { atendimentosDaObra, custoDoAtendimento, ROTULO_SITUACAO_ATENDIMENTO } from '@/domain/posObra'
import { resultadoCompleto, type CenarioDoResultado } from '@/domain/resultado'
import { resumoDeDespesas, tabelaDeTransferencias } from '@/domain/resumoDespesas'
import { situacaoDaVenda } from '@/domain/vendas'
import type { BaseDados } from '@/domain/tipos'

const moeda = (valor: number) => formatarMoeda(valor).replace(/ /g, ' ')
const sinal = (valor: number) => `${valor < 0 ? '− ' : ''}${moeda(Math.abs(valor))}`
const corDe = (valor: number) => (valor < 0 ? '#8C2F2F' : '#1B5E20')
const NOME_DA_SITUACAO = { livre: 'Livre', reservada: 'Reservada', em_andamento: 'Em andamento', concluida: 'Concluída' } as const

const AZUL = '#2F5D8A'
const AZUL_CLARO = '#A9C4DE'
const TERRA = '#A66A3F'
const AMBAR = '#D9A21B'
const ROXO = '#7B5EA7'
const VERDE = '#2E7D32'
const VERMELHO = '#B3392F'
const titulo = (texto: string, margem = 16) => `<h3 style="font-size:10.5pt;margin:${margem}pt 0 4pt">${texto}</h3>`
const quadrado = (cor: string) => `<span style="display:inline-block;width:10pt;height:10pt;background:${cor};vertical-align:middle"></span>`

/** Rosca com o destino da receita. Com prejuízo, a rosca mostra só os custos e o centro avisa. */
function graficoDaReceita(t: { receitaCaixa: number; receitaExtra: number; custoDaObra: number; terreno: number; administrativo: number; imposto: number; custosDaVenda: number; resultado: number; posObra: number; resultadoDepoisDoPosObra: number }): string {
  const partes = [
    { nome: 'Custo da obra', v: t.custoDaObra, cor: AZUL },
    { nome: 'Terreno e taxas', v: t.terreno, cor: TERRA },
    { nome: 'Administrativo da SPE', v: t.administrativo, cor: '#0F766E' },
    { nome: 'Imposto', v: t.imposto, cor: AMBAR },
    { nome: 'Custos das vendas', v: t.custosDaVenda, cor: ROXO },
    { nome: 'Gastos de pós-obra', v: t.posObra, cor: '#6B7280' },
    { nome: t.posObra > 0 ? 'Resultado depois do pós-obra' : 'Resultado', v: Math.max(t.resultadoDepoisDoPosObra, 0), cor: VERDE },
  ]
  const base = partes.reduce((soma, item) => soma + item.v, 0)
  if (!(base > 0)) return ''
  let acumulado = 0
  const fatias = partes.filter((item) => item.v > 0).map((item) => {
    const parte = (item.v / base) * 100
    const desenho = `<circle r="15.9155" cx="21" cy="21" fill="transparent" stroke="${item.cor}" stroke-width="7" stroke-dasharray="${parte} ${100 - parte}" stroke-dashoffset="${25 - acumulado}"/>`
    acumulado += parte
    return desenho
  }).join('')
  const sobra = t.resultadoDepoisDoPosObra
  const perdeu = sobra < 0
  const centro = `<text x="21" y="20" text-anchor="middle" font-size="3.2" fill="#4A4A4A" font-family="Helvetica">${perdeu ? 'Prejuízo' : 'Resultado'}</text>`
    + `<text x="21" y="25" text-anchor="middle" font-size="${perdeu ? 3.6 : 4.6}" font-weight="bold" fill="${perdeu ? VERMELHO : VERDE}" font-family="Helvetica">${perdeu ? sinal(sobra) : `${formatarNumero((sobra / base) * 100)}%`}</text>`
  const legenda = partes.map((item) => `<tr><td style="width:14pt">${quadrado(item.cor)}</td><td>${item.nome}</td><td class="d">${moeda(item.v)}</td><td class="d" style="width:50pt">${formatarNumero((item.v / base) * 100)}%</td></tr>`).join('')
  const receita = t.receitaCaixa + t.receitaExtra
  return titulo('1. Para onde foi a receita da obra', 10)
    + `<table><tr><td style="width:200pt;border:0"><svg viewBox="0 0 42 42" width="190" height="190">${fatias}${centro}</svg></td><td style="border:0;vertical-align:middle"><table>${legenda}</table></td></tr></table>`
    + `<div class="nota">Receita total (Caixa mais valor extra): ${moeda(receita)}. ${perdeu ? 'Com prejuízo, os percentuais são sobre o total dos custos.' : 'As partes somam 100%.'}</div>`
}

export function graficoDosGrupos(grupos: { nome: string; v: number }[], total: number, nomeDoGrafico = '2. Custos da obra por grupo', nota = 'percentual sobre o total geral da obra'): string {
  const lista = grupos.filter((item) => item.v > 0).sort((a, b) => b.v - a.v)
  if (!lista.length || !(total > 0)) return ''
  const maior = lista[0]!.v
  const linhas = lista.map((g) => `<tr><td style="width:34%">${escaparHtml(g.nome)}</td><td><div style="background:${AZUL};height:13pt;width:${(g.v / maior) * 100}%"></div></td><td class="d" style="width:92pt">${moeda(g.v)} <small>${formatarNumero((g.v / total) * 100)}%</small></td></tr>`).join('')
  return titulo(nomeDoGrafico) + `<table>${linhas}</table><div class="nota">Total: ${moeda(total)} (${nota}).</div>`
}

function graficoDosApartamentos(unidades: { titulo: string; resultado: number }[], nomeDoGrafico = '3. Resultado por apartamento'): string {
  const maior = Math.max(0, ...unidades.map((u) => Math.abs(u.resultado)))
  if (!(maior > 0)) return ''
  const linhas = unidades.map((u) => {
    const largura = (Math.abs(u.resultado) / maior) * 100
    const lucro = u.resultado >= 0
    return `<tr><td style="width:17%">${escaparHtml(u.titulo.replace(/ · bloco .*/, ''))}</td>`
      + `<td style="width:36%;text-align:right;border-right:2px solid #1A1A1A"><div style="display:inline-block;background:${VERMELHO};height:13pt;width:${lucro ? 0 : largura}%"></div></td>`
      + `<td style="width:36%"><div style="background:${VERDE};height:13pt;width:${lucro ? largura : 0}%"></div></td>`
      + `<td class="d" style="color:${lucro ? VERDE : VERMELHO};font-weight:700">${sinal(u.resultado)}</td></tr>`
  }).join('')
  return titulo(nomeDoGrafico) + `<table>${linhas}</table><div class="nota">Verde: lucro. Vermelho: prejuízo. A linha preta é o zero.</div>`
}

/** Orçado × realizado por etapa, com a mesma conta da tela de orçado × realizado (material, empreitadas e diárias). */
export function graficoOrcadoRealizado(base: BaseDados, obraId: string, nomeDoGrafico = '4. Por etapa da obra'): string {
  const comparativo = comparativoDaObra(base, obraId)
  const linhas = comparativo.linhas.filter((linha) => linha.orcado > 0 || linha.realizado > 0)
  if (!linhas.length) return `<h2>Orçado × realizado</h2><div class="nota">A obra não tem orçamento aprovado nem gasto de material, empreitada ou diária ligado às etapas.</div>`
  const cabecalho = '<div style="page-break-before:always"></div><h2>Orçado × realizado</h2>'
  const maior = Math.max(...linhas.map((l) => Math.max(l.orcado, l.realizado)))
  const diferenca = (orcado: number, realizado: number) => {
    if (!(orcado > 0)) return realizado > 0 ? '<small>sem orçado</small>' : '—'
    const d = ((realizado - orcado) / orcado) * 100
    return `<span style="color:${d > 0.05 ? VERMELHO : VERDE};font-weight:700">${d > 0.05 ? '+' : d < -0.05 ? '− ' : ''}${formatarNumero(Math.abs(d))}%</span>`
  }
  const valores = (orcado: number, realizado: number) => `<small>orçado</small> ${moeda(orcado)}<br/><small>realizado</small> ${moeda(realizado)}`
  const barras = linhas.map((l) => `<tr><td style="width:24%">${escaparHtml(l.etapa.nome)}</td><td><div style="background:${AZUL_CLARO};height:8pt;width:${(l.orcado / maior) * 100}%"></div><div style="background:${AZUL};height:8pt;margin-top:1.5pt;width:${(l.realizado / maior) * 100}%"></div></td><td class="d" style="width:112pt">${valores(l.orcado, l.realizado)}</td><td class="d" style="width:40pt">${diferenca(l.orcado, l.realizado)}</td></tr>`).join('')
  const orcado = linhas.reduce((soma, l) => soma + l.orcado, 0)
  const realizado = linhas.reduce((soma, l) => soma + l.realizado, 0)
  return cabecalho + titulo(nomeDoGrafico, 10)
    + `<div class="nota" style="margin:0 0 4pt">${quadrado(AZUL_CLARO)} Orçado &nbsp;&nbsp; ${quadrado(AZUL)} Realizado</div>`
    + `<table>${barras}<tr class="total"><td>Total das etapas</td><td></td><td class="d">${valores(orcado, realizado)}</td><td class="d">${diferenca(orcado, realizado)}</td></tr></table>`
    + '<div class="nota">Vermelho: gasto acima do orçado. Verde: dentro do orçado. O orçado e o realizado são os da tela de orçado × realizado: material, empreitadas de mão de obra e diárias.</div>'
}

export const ESTILO = `* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
@page { size: A4; margin: 14mm; }
body { font-family: Helvetica, Arial, sans-serif; font-size: 9.5pt; color: #1A1A1A; }
h1 { font-size: 17pt; margin: 0 0 2pt; } h2 { font-size: 12pt; margin: 14pt 0 5pt; border-bottom: 1px solid #1A1A1A; padding-bottom: 2pt; }
table { width: 100%; border-collapse: collapse; } td, th { padding: 3.5pt 5pt; border-bottom: 1px solid #D0D0D0; vertical-align: top; text-align: left; }
th { background: #F2F2F2; font-size: 8.5pt; } .d { text-align: right; white-space: nowrap; } .i { padding-left: 16pt; } tr.g td { font-weight: 700; background: #F7F7F7; } tr.sub td { font-weight: 700; border-top: 1px solid #1A1A1A; } tr.total td { font-weight: 700; font-size: 11pt; background: #E8E8E8; border-top: 2px solid #1A1A1A; }
small { color: #4A4A4A; font-size: 7.5pt; } .grande { font-size: 24pt; font-weight: 700; } .cx { border: 1px solid #D0D0D0; border-radius: 6pt; padding: 8pt 10pt; margin: 6pt 0; } .nota { margin-top: 5pt; color: #4A4A4A; }
table.quadros { border-collapse: separate; border-spacing: 6pt 0; margin: 8pt -6pt 0; width: calc(100% + 12pt); } table.quadros td.bx { width: 50%; border: 1px solid #D0D0D0; border-top: 3pt solid #B8942F; padding: 6pt 8pt; } .bx h4 { margin: 0 0 4pt; font-size: 10pt; color: #14325C; } .bx table td { border: 0; padding: 0 3pt 0 0; font-size: 8.5pt; font-weight: 700; } .bx table td small { display: block; font-weight: 400; } .bx .m2 { font-size: 14pt; font-weight: 700; }
tr { page-break-inside: avoid; } table.moldura > tbody > tr, table.moldura > thead > tr, table.moldura > tfoot > tr { page-break-inside: auto; }`

/** Atendimentos, material e gastos de pós-obra. `destino` diz onde os gastos entram no relatório. */
export function secoesDePosObra(base: BaseDados, obraId: string, destino: string): string {
  const posObraLista = base.despesas.filter((d) => d.obraId === obraId && d.posObra && !d.unidadeId).sort((a, b) => a.data.localeCompare(b.data))
  const atendimentos = atendimentosDaObra(base, obraId).reverse()
  const atendimentosHtml = atendimentos.length === 0 ? '' : `<h2>Atendimentos de pós-obra</h2><table><tr><th>Data</th><th>Local</th><th>Pedido e o que foi feito</th><th>Situação</th><th class="d">Custo</th></tr>${atendimentos.map((a) => `<tr><td style="white-space:nowrap">${formatarDataIso(a.data)}</td><td>${escaparHtml(a.local)}</td><td>${escaparHtml(a.pedido)}${a.feito ? `<br/><small>Feito: ${escaparHtml(a.feito)}${a.quemFez ? ` (${escaparHtml(a.quemFez)})` : ''}</small>` : ''}${a.fotos.length ? `<br/><small>${a.fotos.length} ${a.fotos.length === 1 ? 'foto' : 'fotos'} no aplicativo</small>` : ''}</td><td>${ROTULO_SITUACAO_ATENDIMENTO[a.situacao]}</td><td class="d">${custoDoAtendimento(base, obraId, a.id).total > 0 ? moeda(custoDoAtendimento(base, obraId, a.id).total) : '—'}</td></tr>`).join('')}</table>`
  const pedidosPosObra = gruposDePedidos(base, obraId)
    .map((grupo) => ({ grupo, valor: grupo.vigente ? itensComDesconto(grupo.vigente).filter((linha) => linha.item.destino?.tipo === 'pos_obra').reduce((soma, linha) => soma + linha.liquido, 0) : 0 }))
    .filter((item) => item.valor > 0)
  const materialPosObra = pedidosPosObra.length === 0 ? '' : `<h2>Material de pós-obra</h2><table><tr><th>Pedido</th><th>Fornecedor</th><th>Atendimento</th><th class="d">Valor</th></tr>${pedidosPosObra.map(({ grupo, valor }) => {
    const fornecedor = base.pessoas.find((pessoa) => pessoa.id === grupo.vigente!.fornecedorId)
    const atendimento = base.atendimentosPosObra.find((item) => item.id === grupo.vigente!.atendimentoId)
    return `<tr><td>${tituloDoPedido(grupo.numero)}</td><td>${fornecedor ? escaparHtml(nomeDaPessoa(fornecedor)) : '—'}</td><td>${atendimento ? escaparHtml(atendimento.local) : '—'}</td><td class="d">${moeda(valor)}</td></tr>`
  }).join('')}<tr class="sub"><td colspan="3">Total do material de pós-obra</td><td class="d">${moeda(pedidosPosObra.reduce((soma, item) => soma + item.valor, 0))}</td></tr></table>`
  return atendimentosHtml + materialPosObra + (posObraLista.length === 0 ? '' : `<h2>Gastos pós-obra</h2><table><tr><th>Data</th><th>Descrição</th><th class="d">Valor</th></tr>${posObraLista.map((d) => `<tr><td style="white-space:nowrap">${formatarDataIso(d.data)}</td><td>${escaparHtml(d.descricao)}${d.situacao === 'a_pagar' ? ' <small>(a pagar)</small>' : ''}</td><td class="d">${moeda(d.valor)}</td></tr>`).join('')}<tr class="sub"><td colspan="2">Total dos gastos pós-obra</td><td class="d">${moeda(posObraLista.reduce((soma, d) => soma + d.valor, 0))}</td></tr></table><div class="nota">Despesas lançadas depois da conclusão da obra. ${destino}</div>`)
}

/** O relatório de resultado da obra em HTML, para virar PDF. Nulo quando o resultado ainda não está pronto. */
export function resultadoEmHtml(base: BaseDados, obraId: string, hoje: string): string | null {
  const obra = base.obras.find((item) => item.id === obraId)
  const completo = resultadoCompleto(base, obraId)
  if (!obra || !completo.pronto) return null
  const { com, sem, temTerreno } = completo
  const t = com.totais
  const linha = (rotulo: string, valor: string, cor = '#000', forte = false) =>
    `<tr${forte ? ' class="total"' : ''}><td>${rotulo}</td><td class="d" style="color:${cor}">${valor}</td></tr>`
  const margem = (numero: number | null) => (numero !== null ? `${formatarNumero(numero)}%` : '—')

  const quadro = (titulo: string, c: CenarioDoResultado) => `<td class="bx"><h4>${titulo}</h4><table><tr><td><small>Venda</small>${moeda(c.venda)}</td><td><small>Custo</small>${moeda(c.custo)}</td><td style="color:${corDe(c.resultado)}"><small>Resultado</small>${sinal(c.resultado)}</td><td class="d"><small>Margem</small>${margem(c.margem)}</td></tr></table></td>`
  const quadroM2 = (titulo: string, m2: { area: number; custo: number } | null, legenda: string) => `<td class="bx"><h4>${titulo}</h4>${m2 ? `<span class="m2">${moeda(m2.custo)}</span> <small>${formatarNumero(m2.area)} m² ${legenda}</small>` : '<small>Preencha a área total no cadastro da obra.</small>'}</td>`
  const quadros = (com.totais.parcial ? '' : `<table class="quadros"><tr>${temTerreno ? quadro('Sem terreno', completo.cenarioSem) + quadro('Com terreno', completo.cenarioCom) : quadro('Resultado (nenhum terreno lançado)', completo.cenarioSem)}</tr></table>`)
    + `<table class="quadros"><tr>${quadroM2('Custo por m² construído', completo.m2Construido, 'de área total')}${quadroM2('Custo por m² privativo', completo.m2Privativo, 'de apartamentos')}</tr></table>`

  const situacaoDe = (unidadeId: string) => {
    const venda = base.vendasUnidade.find((v) => v.unidadeId === unidadeId && !v.desistiuEm)
    return venda ? NOME_DA_SITUACAO[situacaoDaVenda(venda)] : 'Sem venda'
  }

  // Parcial: algum apartamento ainda sem o pagamento da Caixa.
  const parcial = t.parcial
  const faixa = `<div style="margin-top:6pt;padding:6pt 10pt;background:${parcial ? '#8A5A12' : '#1B5E20'};color:#fff;font-weight:700;font-size:12pt;border-radius:4px">${parcial ? 'RESULTADO PARCIAL' : 'RESULTADO FINAL'}<span style="font-weight:400;font-size:9pt"> · ${t.unidadesVendidas} de ${t.unidades} apartamentos concretizados</span></div>`
  // Cada linha com o valor sem e com terreno. Sem terreno lançado, sai só uma coluna.
  const cor = (valor: number) => (valor < 0 ? '#8C2F2F' : '#1A1A1A')
  const celula = (valor: number) => `<td class="d" style="color:${cor(valor)}">${sinal(valor)}</td>`
  const duas = (rotulo: string, semTerrenoValor: number, comTerrenoValor: number, forte = false) =>
    `<tr${forte ? ' class="total"' : ''}><td>${rotulo}</td>${celula(semTerrenoValor)}${temTerreno ? celula(comTerrenoValor) : ''}</tr>`
  const cabecalho = `<tr><th></th>${temTerreno ? '<th class="d">Sem terreno</th><th class="d">Com terreno</th>' : '<th class="d">Valor</th>'}</tr>`
  const s = sem.totais
  const resumoParcial = `<h2>Resumo</h2><table>${cabecalho}
${duas(`Vendas concretizadas (${t.unidadesVendidas})`, completo.cenarioSem.venda, completo.cenarioCom.venda)}
${duas('Imposto e custos dessas vendas', -(s.imposto + s.custosDaVenda), -(t.imposto + t.custosDaVenda))}
${duas('Custo da obra', -s.custoDaObra, -t.custoDaObra)}
${temTerreno ? `<tr><td>Terreno</td><td class="d">—</td>${celula(-t.terreno)}</tr>` : ''}
${t.administrativo > 0 ? duas('Administrativo da SPE', -s.administrativo, -t.administrativo) : ''}
${duas('Resultado parcial', s.resultado, t.resultado, true)}
${t.unidadesAguardando > 0 ? duas(`Aguardando o pagamento da Caixa (${t.unidadesAguardando})`, s.resultadoQuandoPagar - s.resultado, t.resultadoQuandoPagar - t.resultado) + duas('Resultado quando a Caixa pagar', s.resultadoQuandoPagar, t.resultadoQuandoPagar, true) : ''}
${t.posObra > 0 ? duas('Gastos de pós-obra', -s.posObra, -t.posObra) + duas('Parcial depois do pós-obra', s.resultadoDepoisDoPosObra, t.resultadoDepoisDoPosObra, true) : ''}
</table>
<h2>Ganho e a recuperar</h2><table>${cabecalho}
${duas(`Lucro dos apartamentos concretizados (${t.unidadesVendidas})`, s.lucroDasConcretizadas, t.lucroDasConcretizadas)}
${duas(`Custo dos ainda não recebidos (${t.unidades - t.unidadesVendidas})`, s.resultadoDasDemais, t.resultadoDasDemais)}
${duas('Resultado parcial', s.resultado, t.resultado, true)}
<tr><td>Margem dos concretizados</td><td class="d">${margem(s.margemDasConcretizadas)}</td>${temTerreno ? `<td class="d">${margem(t.margemDasConcretizadas)}</td>` : ''}</tr>
</table>
<div class="nota">A venda só entra no resultado depois do pagamento da Caixa. Já recebido das vendas concretizadas: ${moeda(t.recebido)}. Contas da obra ainda a pagar, já contadas: ${moeda(t.aPagar)}.</div>`
  const NOME_NO_RESULTADO = { concretizada: 'Concretizada', aguardando: 'Aguardando a Caixa', reservada: 'Reservada', a_venda: 'À venda' } as const
  const unidadesParcial = `<h2>Por apartamento${temTerreno ? ' (com terreno)' : ''}</h2><table><tr><th>Apto</th><th>Situação</th><th class="d">Venda</th><th class="d">Imposto e custos</th><th class="d">${t.administrativo > 0 ? 'Obra e administrativo' : temTerreno ? 'Obra e terreno' : 'Obra'}</th><th class="d">Resultado hoje</th></tr>${com.unidades.map((u) => {
    const concretizada = u.situacao === 'concretizada'
    return `<tr><td style="white-space:nowrap">${escaparHtml(u.titulo)}</td><td>${NOME_NO_RESULTADO[u.situacao]}</td><td class="d">${concretizada ? moeda(u.receitaCaixa + u.receitaExtra) : '—'}</td><td class="d">${u.imposto + u.custosDaVenda > 0 ? sinal(-(u.imposto + u.custosDaVenda)) : '—'}</td><td class="d">${sinal(-(u.custoDaObra + u.terreno + u.administrativo))}</td><td class="d" style="color:${corDe(u.resultado)};font-weight:700">${sinal(u.resultado)}</td></tr>`
  }).join('')}</table>`
  const unidades = sem.unidades.map((u) => `<tr><td style="white-space:nowrap">${escaparHtml(u.titulo)}</td><td style="white-space:nowrap">${formatarNumero(u.area)} m²</td><td>${situacaoDe(u.unidadeId)}</td><td class="d">${moeda(u.receitaCaixa + u.receitaExtra)}</td>`
    + `<td class="d">${moeda(u.imposto)}<br/><small>${escaparHtml(u.rotuloDoImposto)}</small></td><td class="d">${moeda(u.custoDaObra + u.administrativo)}</td><td class="d">${moeda(u.custosDaVenda)}</td>`
    + `<td class="d" style="color:${corDe(u.resultado)};font-weight:700">${sinal(u.resultado)}</td></tr>`).join('')
  const comparacao = temTerreno ? `<h2>Resultado de venda com e sem terreno</h2><table><tr><th>Apto</th><th class="d">Sem terreno</th><th class="d">Margem</th><th class="d">Terreno</th><th class="d">Com terreno</th><th class="d">Margem</th></tr>${sem.unidades.map((u, indice) => {
    const c = com.unidades[indice]!
    return `<tr><td style="white-space:nowrap">${escaparHtml(u.titulo)}</td><td class="d">${sinal(u.resultado)}</td><td class="d">${margem(u.margem)}</td><td class="d">− ${moeda(c.terreno)}</td><td class="d" style="color:${corDe(c.resultado)};font-weight:700">${sinal(c.resultado)}</td><td class="d">${margem(c.margem)}</td></tr>`
  }).join('')}<tr class="total"><td>Total</td><td class="d">${sinal(sem.totais.resultado)}</td><td class="d">${margem(completo.cenarioSem.margem)}</td><td class="d">− ${moeda(t.terreno)}</td><td class="d">${sinal(t.resultado)}</td><td class="d">${margem(completo.cenarioCom.margem)}</td></tr></table>` : ''

  const vendas = base.vendasUnidade.filter((v) => v.obraId === obraId && !v.desistiuEm).map((v) => {
    const unidade = base.unidades.find((item) => item.id === v.unidadeId)
    const extra = v.extraDoCliente
    const baixadas = extra ? extra.parcelas.filter((p) => p.baixa).length : 0
    const recebidas = extra ? extra.parcelas.filter((p) => p.recebidaEm).length : 0
    const caixa = v.recebidoEm ? `Recebida em ${formatarDataIso(v.recebidoEm)}` : v.valorCaixa ? 'Prevista' : '—'
    return `<tr><td>Apto ${escaparHtml(unidade?.numero ?? '')}</td><td>${escaparHtml(v.cliente?.nome ?? v.interessado ?? '—')}</td><td class="d">${v.valorCaixa ? moeda(v.valorCaixa) : '—'}</td><td>${caixa}</td>`
      + `<td class="d">${extra ? `${moeda(extra.valor)}<br/><small>${recebidas} ${recebidas === 1 ? 'recebida' : 'recebidas'}${baixadas ? `, ${baixadas} baixada${baixadas > 1 ? 's' : ''}` : ''}</small>` : '—'}</td></tr>`
  }).join('')

  const resumo = resumoDeDespesas(base, obraId, '')
  const grupos = resumo.grupos.map((g) => `<tr class="g"><td colspan="2">${escaparHtml(g.nome)}</td></tr>`
    + g.categorias.map((c) => `<tr><td class="i">${escaparHtml(c.nome)}</td><td class="d">${moeda(c.pago + c.aPagar)}${c.aPagar > 0 ? ` <small>(a pagar ${moeda(c.aPagar)})</small>` : ''}</td></tr>`).join('') + `<tr class="sub"><td>Subtotal · ${escaparHtml(g.nome)}</td><td class="d">${moeda(g.pago + g.aPagar)}</td></tr>`).join('')

  const centavosDoTerreno = resumo.grupos.filter((g) => g.nome.trim().toLowerCase() === 'terreno').reduce((soma, g) => soma + Math.round((g.pago + g.aPagar) * 100), 0)
  const totalSemTerreno = (Math.round((resumo.pago + resumo.aPagar) * 100) - centavosDoTerreno) / 100

  const etapas = custosPorEtapa(base, obraId)
  const valor = (numero: number) => (numero > 0 ? moeda(numero) : '—')
  const colunas = (despesas: number, material: number, empreitada: number, total: number) => `<td class="d">${valor(despesas)}</td><td class="d">${valor(material)}</td><td class="d">${valor(empreitada)}</td><td class="d">${moeda(total)}</td>`
  const somaDasEtapas = (campo: 'despesas' | 'material' | 'empreitada' | 'total') => etapas.reduce((soma, item) => soma + item[campo], 0)
  const porEtapa = etapas.map((item) => `<tr><td>${escaparHtml(item.nome)}</td>${colunas(item.despesas, item.material, item.empreitada, item.total)}</tr>`).join('')

  const gastosPosObra = secoesDePosObra(base, obraId, 'Ficam fora do custo da obra e são descontados em “Resultado depois do pós-obra”.')
  // O relatório é do administrador, que vê todos os contratos e pedidos.
  const admin = base.usuarios.find((item) => item.administradorGeral)?.id ?? ''
  const fluxo = totaisDoFluxo([...fluxoFinanceiro(base, hoje), ...contratosNoFluxo(base, admin, hoje)].filter((item) => item.obraId === obraId))
  // No parcial, a rosca da receita sai: ela mostraria "prejuízo" onde só há custo a recuperar.
  const grafico = (numero: number, nome: string) => `${parcial ? numero - 1 : numero}. ${nome}`
  const graficos = '<div style="page-break-before:always"></div><h2>Gráficos</h2>'
    + (parcial ? '' : graficoDaReceita(t))
    + graficoDosGrupos(resumo.grupos.map((g) => ({ nome: g.nome, v: g.pago + g.aPagar })), resumo.pago + resumo.aPagar, grafico(2, 'Custos da obra por grupo'))
    + graficoDosApartamentos(com.unidades, grafico(3, 'Resultado por apartamento'))
    + graficoOrcadoRealizado(base, obraId, grafico(4, 'Por etapa da obra'))
  const local = [obra.cidade, obra.uf].filter(Boolean).join('-')

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><style>${ESTILO}</style></head><body>
<table style="margin-bottom:6pt"><tr><td style="border:0;padding:0;width:50%"><img src="${LOGO_PDF}" alt="A&amp;S Construtora" style="height:46pt;display:block"/></td>
<td style="border:0;padding:0;text-align:right;vertical-align:bottom"><h1>Resultado da obra</h1></td></tr></table>
<div>${escaparHtml(obra.nome)}${local ? ` · ${escaparHtml(local)}` : ''} · obra concluída · posição em ${formatarDataIso(hoje)}</div>
${faixa}
${parcial ? resumoParcial : ''}
${quadros}
${t.aPagar > 0 ? `<div class="cx" style="color:#8C2F2F"><b>Atenção:</b> há ${moeda(t.aPagar)} ainda a pagar, já contados neste resultado. Dê baixa em Contas a pagar.</div>` : ''}
${parcial ? unidadesParcial : `<h2>Resumo</h2><table>
${linha('Receita do valor da Caixa (contratado)', moeda(t.receitaCaixa))}
${linha('Valor extra combinado com os clientes (sem imposto)', moeda(t.receitaExtra))}
${t.perdaComInadimplencia > 0 ? linha('Baixado sem pagamento (não entra na receita)', moeda(t.perdaComInadimplencia), '#8C2F2F') : ''}
${linha('Imposto sobre o valor da Caixa', `− ${moeda(t.imposto)}`)}
${linha('<b>Custo da obra</b> (dividido pela área privativa)', `<b>− ${moeda(t.custoDaObra)}</b>`)}
${t.administrativo > 0 ? linha('Administrativo da SPE', `− ${moeda(t.administrativo)}`) : ''}
${t.posObraDaMatriz > 0 ? linha('Do pós-obra, pago pela matriz (depois da baixa)', moeda(t.posObraDaMatriz)) : ''}
${linha('Custos das vendas (ITBI, cartório, Caixa, comissões)', `− ${moeda(t.custosDaVenda)}`)}
${temTerreno ? linha('Resultado sem terreno', sinal(sem.totais.resultado), corDe(sem.totais.resultado), true) + linha('Terreno e taxas da compra', `− ${moeda(t.terreno)}`) : ''}
${linha(temTerreno ? 'Resultado com terreno' : 'Resultado da obra', sinal(t.resultado), corDe(t.resultado), true)}
${t.posObra > 0 ? linha('Gastos de pós-obra (retrabalho e garantia)', `− ${moeda(t.posObra)}`, '#8A5A12') + linha(temTerreno ? 'Com terreno, depois do pós-obra' : 'Resultado depois do pós-obra', sinal(t.resultadoDepoisDoPosObra), corDe(t.resultadoDepoisDoPosObra), true) : ''}
</table>
<div class="nota">Já recebido da receita: ${moeda(t.recebido)}. Contas da obra ainda a pagar, já contadas: ${moeda(t.aPagar)}. O custo por m² considera só o custo da obra, sem terreno, imposto, vendas e pós-obra.</div>
<h2>Resultado de venda por apartamento</h2><table><tr><th>Apto</th><th>Área</th><th>Venda</th><th class="d">Receita</th><th class="d">Imposto</th><th class="d">${t.administrativo > 0 ? 'Obra e adm.' : 'Obra'}</th><th class="d">Custos venda</th><th class="d">${temTerreno ? 'Sem terreno' : 'Resultado'}</th></tr>${unidades}</table>
<div class="nota">Os apartamentos sem receita recebem a parte do custo da obra pela área, por isso podem aparecer negativos.</div>`}
${comparacao}
<div style="page-break-inside:avoid"><h2>Vendas</h2><table><tr><th>Apto</th><th>Comprador</th><th class="d">Caixa</th><th>Situação da Caixa</th><th class="d">Valor extra</th></tr>${vendas}</table></div>
<h2>Custos da obra por categoria</h2><table>${grupos}<tr class="total"><td>Total geral da obra</td><td class="d">${moeda(resumo.pago + resumo.aPagar)}</td></tr>${centavosDoTerreno > 0 ? `<tr class="total"><td>Total sem o terreno</td><td class="d">${moeda(totalSemTerreno)}</td></tr>` : ''}</table>
${tabelaDeTransferencias(base, obraId, '')}
<div class="nota">Pago: ${moeda(resumo.pago)} · a pagar: ${moeda(resumo.aPagar)}. O total geral inclui o terreno, os custos das vendas e os gastos de pós-obra.${centavosDoTerreno > 0 ? ' O total sem o terreno tira o grupo Terreno (valor, impostos e taxas da compra).' : ''}</div>
<h2>Custos da obra por etapa</h2><table><tr><th>Etapa</th><th class="d">Despesas</th><th class="d">Material</th><th class="d">Empreitada</th><th class="d">Total</th></tr>${porEtapa}<tr class="sub"><td>Total das etapas</td>${colunas(somaDasEtapas('despesas'), somaDasEtapas('material'), somaDasEtapas('empreitada'), somaDasEtapas('total'))}</tr></table>
<div class="nota">Empreitadas pelo valor contratado, pagas ou não. Material pelo que foi recebido direto na etapa ou usado do estoque. Engenheiro e encarregado, material ainda no estoque ou não recebido, terreno, taxas de venda e despesas sem etapa não aparecem aqui: por isso este total pode ser menor que o custo da obra.</div>
${gastosPosObra}<div style="page-break-inside:avoid"><h2>A pagar e a receber em ${formatarDataIso(hoje)}</h2><table>
${linha('A receber (parcelas em aberto)', moeda(fluxo.receber.aReceber))}${linha('A receber, previsto sem data (Caixa)', moeda(fluxo.receber.previsto))}
${linha('A pagar (contas em aberto)', moeda(fluxo.pagar.aReceber))}${linha('A pagar, previsto sem data (comissão e material na entrega)', moeda(fluxo.pagar.previsto))}
</table></div>${graficos}</body></html>`
}
