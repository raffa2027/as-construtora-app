import { custosPorEtapa } from '@/domain/comparativo'
import { baseDoCusto, custoDaObra, type CustoPorM2 } from '@/domain/custoDaObra'
import { formatarDataIso, formatarMoeda, formatarNumero } from '@/domain/datas'
import { LOGO_PDF } from '@/domain/logoPdf'
import { escaparHtml } from '@/domain/relatorioOrcamento'
import { ESTILO, graficoDosGrupos, graficoOrcadoRealizado, secoesDePosObra } from '@/domain/relatorioResultado'
import { tabelaDeTransferencias, type GrupoDoResumo } from '@/domain/resumoDespesas'
import type { BaseDados } from '@/domain/tipos'

const moeda = (valor: number) => formatarMoeda(valor).replace(/\s/g, ' ')
const CORES = ['#2F5D8A', '#A9C4DE', '#D9A21B', '#7B5EA7', '#2E7D32', '#6B7280', '#B3392F']
const COR_DO_TERRENO = '#A66A3F'

/** Rosca com a parte de cada grupo no custo. O terreno fica sempre na mesma cor. */
function graficoDaDivisao(partes: { nome: string; v: number; cor: string }[], total: number): string {
  if (!(total > 0)) return ''
  let acumulado = 0
  const fatias = partes.map((item) => {
    const parte = (item.v / total) * 100
    const desenho = `<circle r="15.9155" cx="21" cy="21" fill="transparent" stroke="${item.cor}" stroke-width="7" stroke-dasharray="${parte} ${100 - parte}" stroke-dashoffset="${25 - acumulado}"/>`
    acumulado += parte
    return desenho
  }).join('')
  const centro = `<text x="21" y="20" text-anchor="middle" font-size="3.2" fill="#4A4A4A" font-family="Helvetica">Custo total</text><text x="21" y="25" text-anchor="middle" font-size="2.8" font-weight="bold" font-family="Helvetica">${moeda(total)}</text>`
  const legenda = partes.map((item) => `<tr><td style="width:14pt"><span style="display:inline-block;width:10pt;height:10pt;background:${item.cor}"></span></td><td>${escaparHtml(item.nome)}</td><td class="d">${moeda(item.v)}</td><td class="d" style="width:50pt">${formatarNumero((item.v / total) * 100)}%</td></tr>`).join('')
  return `<h3 style="font-size:10.5pt;margin:10pt 0 4pt">1. Divisão de custos</h3><table><tr><td style="width:200pt;border:0"><svg viewBox="0 0 42 42" width="190" height="190">${fatias}${centro}</svg></td><td style="border:0;vertical-align:middle"><table>${legenda}</table></td></tr></table>`
}

/** O relatório de custo da obra em HTML, para virar PDF. Nada de venda entra aqui. */
export function custoEmHtml(base: BaseDados, obraId: string, hoje: string): string | null {
  const obra = base.obras.find((item) => item.id === obraId)
  const custo = custoDaObra(base, obraId)
  if (!obra || !custo) return null
  const valorDe = (grupo: GrupoDoResumo) => Math.round((grupo.pago + grupo.aPagar) * 100) / 100
  const linha = (rotulo: string, valor: string, forte = false) => `<tr${forte ? ' class="total"' : ''}><td>${rotulo}</td><td class="d">${valor}</td></tr>`
  const local = [obra.cidade, obra.uf].filter(Boolean).join('-')
  const temTerreno = custo.terreno > 0

  const faixa = custo.concluida
    ? { cor: '#1B5E20', titulo: 'OBRA CONCLUÍDA', detalhe: `${obra.dataRealTermino ? `em ${formatarDataIso(obra.dataRealTermino)} · ` : ''}custo final` }
    : { cor: '#1F6FB2', titulo: 'OBRA AINDA EM ANDAMENTO', detalhe: `custo lançado até ${formatarDataIso(hoje)}` }

  const resumo = custo.grupos.map((g) => linha(escaparHtml(g.nome), moeda(valorDe(g)))).join('')
    + linha('Custo da obra sem o terreno', moeda(custo.semTerreno), true)
    + (temTerreno ? linha('Terreno', `+ ${moeda(custo.terreno)}`) + linha('Custo da obra com o terreno', moeda(custo.comTerreno), true) : '')
    + (custo.posObra > 0 ? linha('Pós-obra<br/><small>gastos depois da obra concluída</small>', `+ ${moeda(custo.posObra)}`) + linha('Custo total com o pós-obra', moeda(custo.totalComPosObra), true) : '')

  const linhaM2 = (nome: string, m2: CustoPorM2 | null, falta: string) => `<tr><td>${nome}</td>${m2
    ? `<td class="d">${formatarNumero(m2.area)} m²</td><td class="d"><b>${moeda(m2.sem)}</b></td>${temTerreno ? `<td class="d"><b>${moeda(m2.com)}</b></td>` : ''}`
    : `<td colspan="${temTerreno ? 3 : 2}"><small>${falta}</small></td>`}</tr>`
  const metroQuadrado = `<h2>Custo por metro quadrado${custo.concluida ? '' : ' (parcial)'}</h2><table><tr><th></th><th class="d">Área</th><th class="d">${temTerreno ? 'Sem o terreno' : 'Custo'}</th>${temTerreno ? '<th class="d">Com o terreno</th>' : ''}</tr>`
    + linhaM2('m² construído (área total)', custo.m2Construido, 'Preencha a área total no cadastro da obra.')
    + linhaM2('m² privativo (apartamentos)', custo.m2Privativo, 'Cadastre a área privativa de todas as unidades.') + '</table>'

  const bloco = (g: GrupoDoResumo) => `<tr class="g"><td colspan="2">${escaparHtml(g.nome)}</td></tr>`
    + g.categorias.map((c) => `<tr><td class="i">${escaparHtml(c.nome)}</td><td class="d">${moeda(c.pago + c.aPagar)}${c.aPagar > 0 ? ` <small>(a pagar ${moeda(c.aPagar)})</small>` : ''}</td></tr>`).join('')
    + `<tr class="sub"><td>Subtotal · ${escaparHtml(g.nome)}</td><td class="d">${moeda(valorDe(g))}</td></tr>`
  const categorias = `<div style="page-break-before:always"></div><h2>Despesas por grupo e categoria</h2><table>${custo.grupos.map(bloco).join('')}${linha('Custo da obra, sem o terreno', moeda(custo.semTerreno), true)}${custo.grupoTerreno ? bloco(custo.grupoTerreno) + linha('Custo total, com o terreno', moeda(custo.comTerreno), true) : ''}</table>`
    + `<div class="nota">Pago: ${moeda(custo.pago)} · a pagar: ${moeda(custo.aPagar)}. Custos de venda, imposto sobre a venda e pós-obra não entram nesta lista.</div>`

  const etapas = custosPorEtapa(baseDoCusto(base), obraId)
  const valor = (numero: number) => (numero > 0 ? moeda(numero) : '—')
  const soma = (campo: 'despesas' | 'material' | 'empreitada' | 'total') => etapas.reduce((total, item) => total + item[campo], 0)
  const colunas = (despesas: number, material: number, empreitada: number, total: number) => `<td class="d">${valor(despesas)}</td><td class="d">${valor(material)}</td><td class="d">${valor(empreitada)}</td><td class="d">${moeda(total)}</td>`
  const porEtapa = etapas.length === 0 ? '' : `<h2>Custos da obra por etapa</h2><table><tr><th>Etapa</th><th class="d">Despesas</th><th class="d">Material</th><th class="d">Empreitada</th><th class="d">Total</th></tr>${etapas.map((item) => `<tr><td>${escaparHtml(item.nome)}</td>${colunas(item.despesas, item.material, item.empreitada, item.total)}</tr>`).join('')}<tr class="sub"><td>Total das etapas</td>${colunas(soma('despesas'), soma('material'), soma('empreitada'), soma('total'))}</tr></table>`
    + '<div class="nota">Empreitadas pelo valor contratado, pagas ou não. Material pelo que foi recebido direto na etapa ou usado do estoque. Engenheiro e encarregado, material ainda no estoque ou não recebido, terreno e despesas sem etapa não aparecem aqui: por isso este total pode ser menor que o custo da obra.</div>'

  const partes = [
    ...custo.grupos.map((g, indice) => ({ nome: g.nome, v: valorDe(g), cor: CORES[indice % CORES.length]! })),
    ...(custo.grupoTerreno ? [{ nome: custo.grupoTerreno.nome, v: custo.terreno, cor: COR_DO_TERRENO }] : []),
  ].sort((a, b) => b.v - a.v)
  const graficos = '<div style="page-break-before:always"></div><h2>Gráficos</h2>'
    + graficoDaDivisao(partes, custo.comTerreno)
    + graficoDosGrupos(partes, custo.comTerreno, '2. Custos por grupo', 'percentual sobre o custo total, sem o pós-obra')
    + graficoOrcadoRealizado(base, obraId, '3. Por etapa da obra')

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><style>${ESTILO}</style></head><body>
<table style="margin-bottom:6pt"><tr><td style="border:0;padding:0;width:50%"><img src="${LOGO_PDF}" alt="A&amp;S Construtora" style="height:46pt;display:block"/></td>
<td style="border:0;padding:0;text-align:right;vertical-align:bottom"><h1>Custo da obra</h1></td></tr></table>
<div>${escaparHtml(obra.nome)}${local ? ` · ${escaparHtml(local)}` : ''} · posição em ${formatarDataIso(hoje)}</div>
<div style="margin-top:6pt;padding:6pt 10pt;background:${faixa.cor};color:#fff;font-weight:700;font-size:12pt;border-radius:4px">${faixa.titulo}<span style="font-weight:400;font-size:9pt"> · ${faixa.detalhe}</span></div>
<h2>Resumo</h2><table>${resumo}</table>
${metroQuadrado}
${categorias}
${tabelaDeTransferencias(base, obraId, '')}
${porEtapa}
${secoesDePosObra(base, obraId, 'Ficam fora do custo da obra e aparecem somados à parte no Resumo.')}
${graficos}</body></html>`
}
