import { nomeDaEmpresa } from '@/domain/aparencia'
import { formatarDataIso, formatarMoeda, formatarNumero } from '@/domain/datas'
import { marcaDoPdf } from '@/domain/marcaPdf'
import { etapaCompleta, precoDoItem, resumoDaObra, ROTULO_SITUACAO, tituloDoOrcamento, totalDoItem, totaisDoOrcamento } from '@/domain/orcamento'
import type { BaseDados, ItemOrcamento, Obra } from '@/domain/tipos'

export function escaparHtml(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function textoDoItem(item: ItemOrcamento): string {
  if (item.origem === 'proprio') return 'Item próprio'
  if (item.origem === 'insumo') return 'Insumo SINAPI'
  return item.modo === 'com_mao_de_obra' ? 'SINAPI · com mão de obra' : 'SINAPI · sem mão de obra'
}

const ESTILO = `
  @page { margin: 40px 30px; }
  body { font-family: Helvetica, Arial, sans-serif; color: #1c1c1e; font-size: 11px; margin: 0; padding: 0 16px; }
  .topo { margin: 8px 0 14px; }
  .topo img { height: 64px; display: block; }
  h1 { font-size: 20px; margin: 0 0 2px; }
  h2 { font-size: 15px; margin: 18px 0 6px; border-bottom: 2px solid #1c1c1e; padding-bottom: 3px; }
  h3 { font-size: 12px; margin: 12px 0 4px; }
  .sub { color: #666; font-size: 11px; margin-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
  th { text-align: left; font-size: 10px; font-weight: bold; color: #1c1c1e; border-bottom: 1px solid #999; padding: 3px 4px; }
  td { padding: 3px 4px; border-bottom: 1px solid #e4e4e4; vertical-align: top; }
  .n { text-align: right; white-space: nowrap; }
  .fino { color: #666; font-size: 9px; }
  .total td { font-weight: bold; border-top: 2px solid #1c1c1e; border-bottom: none; }
  .aviso { background: #fff4d6; border: 1px solid #e0b84a; padding: 5px 8px; margin: 6px 0; font-size: 10px; }
  tr { page-break-inside: avoid; }
`

export function documento(base: BaseDados, titulo: string, corpo: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escaparHtml(titulo)}</title><style>${ESTILO}</style></head><body><div class="topo">${marcaDoPdf(base, '64px')}</div>${corpo}</body></html>`
}

function tabelaTotais(totais: ReturnType<typeof totaisDoOrcamento>, rotuloTotal: string): string {
  const linha = (rotulo: string, valor: number) => `<tr><td>${rotulo}</td><td class="n">${formatarMoeda(valor)}</td></tr>`
  return `<table style="width:55%;margin-left:auto">
    ${linha('Material SINAPI', totais.materialSinapi)}
    ${linha('Mão de obra SINAPI', totais.maoDeObraSinapi)}
    ${totais.outrosSinapi !== 0 ? linha('Equipamento e outros da SINAPI', totais.outrosSinapi) : ''}
    ${linha('Empreitadas', totais.empreitada)}
    ${linha('Itens próprios', totais.proprios)}
    <tr class="total"><td>${rotuloTotal}</td><td class="n">${formatarMoeda(totais.total)}</td></tr>
  </table>`
}

/** Itens e empreitadas de uma etapa, orçamento por orçamento, e os totais. Devolve o trecho de HTML e se há conteúdo. */
function blocoDaEtapa(base: BaseDados, etapaId: string, incluirEmAndamento: boolean): { html: string; vazio: boolean; total: number } {
  const completa = etapaCompleta(base, etapaId, { incluirEmAndamento })
  if (!completa || completa.orcamentos.length === 0) return { html: '', vazio: true, total: 0 }
  const partes = completa.orcamentos.map((orcamento) => {
    const itens = orcamento.itens.map((item, indice) => `<tr>
      <td>${indice + 1}</td>
      <td>${escaparHtml(item.descricao)}<div class="fino">${escaparHtml([textoDoItem(item), item.codigo ? `código ${item.codigo}` : '', item.mes ? `tabela ${item.mes.slice(5)}/${item.mes.slice(0, 4)}` : ''].filter(Boolean).join(' · '))}</div></td>
      <td class="n">${formatarNumero(item.quantidade)}${item.unidade ? ` ${escaparHtml(item.unidade.toLowerCase())}` : ''}</td>
      <td class="n">${formatarMoeda(precoDoItem(item))}</td>
      <td class="n">${formatarMoeda(totalDoItem(item))}</td>
    </tr>`).join('')
    const empreitadas = orcamento.empreitadas.map((empreitada) => `<tr>
      <td></td>
      <td>Empreitada: ${escaparHtml([empreitada.atividade, empreitada.detalhe].filter(Boolean).join(' · '))}<div class="fino">${escaparHtml(base.pessoas.find((pessoa) => pessoa.id === empreitada.empreiteiroId)?.nome ?? 'Empreiteiro não informado')}</div></td>
      <td class="n">1</td><td class="n">${formatarMoeda(empreitada.valor)}</td><td class="n">${formatarMoeda(empreitada.valor)}</td>
    </tr>`).join('')
    const situacao = orcamento.situacao === 'aprovado' ? '' : ` · ${escaparHtml(ROTULO_SITUACAO[orcamento.situacao])} (não vale ainda)`
    return `<h3>${escaparHtml(tituloDoOrcamento(orcamento.numero))}${orcamento.revisao > 1 ? ` · revisão ${orcamento.revisao}` : ''}${situacao}</h3>
      <table><thead><tr><th></th><th>Descrição</th><th class="n">Quantidade</th><th class="n">Preço</th><th class="n">Total</th></tr></thead>
      <tbody>${itens}${empreitadas}
      <tr class="total"><td></td><td>Subtotal</td><td></td><td></td><td class="n">${formatarMoeda(totaisDoOrcamento(orcamento).total)}</td></tr></tbody></table>`
  }).join('')
  const aviso = completa.incluiNaoAprovado ? '<div class="aviso">Atenção: este documento inclui orçamento que ainda não foi aprovado.</div>' : ''
  return { html: aviso + partes + tabelaTotais(completa.totais, 'Total da etapa'), vazio: false, total: completa.totais.total }
}

export function htmlDaEtapa(base: BaseDados, obra: Obra, etapaId: string, incluirEmAndamento: boolean, emitidoEm: string): string {
  const etapa = base.etapas.find((item) => item.id === etapaId)
  const bloco = blocoDaEtapa(base, etapaId, incluirEmAndamento)
  const corpo = `<h1>Orçamento da etapa: ${escaparHtml(etapa?.nome ?? '')}</h1>
    <div class="sub">${[obra.nome, nomeDaEmpresa(base)].filter(Boolean).map(escaparHtml).join(' · ')} · emitido em ${formatarDataIso(emitidoEm)}</div>
    ${bloco.vazio ? '<p>Esta etapa ainda não tem orçamento.</p>' : bloco.html}`
  return documento(base, `Orçamento - ${etapa?.nome ?? ''}`, corpo)
}

/** Obra inteira: um resumo por etapa e, em seguida, todos os itens de cada etapa orçada (só o aprovado). */
export function htmlDaObra(base: BaseDados, obra: Obra, emitidoEm: string): string {
  const resumo = resumoDaObra(base, obra.id)
  const orcadas = resumo.etapas.filter((item) => item.grupos.some((grupo) => grupo.vigente))
  const linhasResumo = resumo.etapas.map((item) => `<tr>
    <td>${escaparHtml(item.etapa.nome)}</td><td>${escaparHtml(ROTULO_SITUACAO[item.situacao])}</td>
    <td class="n">${item.totalAprovado > 0 ? formatarMoeda(item.totalAprovado) : '—'}</td></tr>`).join('')
  const detalhes = orcadas.map((item) => `<h2>${escaparHtml(item.etapa.nome)}</h2>${blocoDaEtapa(base, item.etapa.id, false).html}`).join('')
  const corpo = `<h1>Orçamento da obra: ${escaparHtml(obra.nome)}</h1>
    <div class="sub">${nomeDaEmpresa(base) ? `${escaparHtml(nomeDaEmpresa(base))} · ` : ''}emitido em ${formatarDataIso(emitidoEm)} · ${resumo.etapasOrcadas} de ${resumo.etapasTotal} etapas orçadas (só orçamento aprovado)</div>
    <table><thead><tr><th>Etapa</th><th>Situação</th><th class="n">Total aprovado</th></tr></thead>
      <tbody>${linhasResumo}<tr class="total"><td>Total da obra</td><td></td><td class="n">${formatarMoeda(resumo.totalAprovado)}</td></tr></tbody></table>
    ${orcadas.length === 0 ? '<p>Nenhuma etapa desta obra tem orçamento aprovado.</p>' : detalhes}`
  return documento(base, `Orçamento - ${obra.nome}`, corpo)
}

// ---------------------------------------------------------------- texto para enviar por WhatsApp e outros apps

function linhasDaEtapa(base: BaseDados, etapaId: string, incluirEmAndamento: boolean): string[] {
  const completa = etapaCompleta(base, etapaId, { incluirEmAndamento })
  if (!completa || completa.orcamentos.length === 0) return []
  const linhas: string[] = []
  for (const orcamento of completa.orcamentos) {
    linhas.push(`${tituloDoOrcamento(orcamento.numero)}${orcamento.situacao === 'aprovado' ? '' : ` (${ROTULO_SITUACAO[orcamento.situacao]}, não vale ainda)`}`)
    orcamento.itens.forEach((item, indice) => {
      linhas.push(`${indice + 1}. ${item.descricao} — ${formatarNumero(item.quantidade)}${item.unidade ? ` ${item.unidade.toLowerCase()}` : ''} × ${formatarMoeda(precoDoItem(item))} = ${formatarMoeda(totalDoItem(item))}`)
    })
    for (const empreitada of orcamento.empreitadas) {
      const nome = base.pessoas.find((pessoa) => pessoa.id === empreitada.empreiteiroId)?.nome
      linhas.push(`Empreitada: ${[empreitada.atividade, empreitada.detalhe].filter(Boolean).join(' · ')}${nome ? ` (${nome})` : ''} — ${formatarMoeda(empreitada.valor)}`)
    }
    linhas.push(`Subtotal: ${formatarMoeda(totaisDoOrcamento(orcamento).total)}`, '')
  }
  linhas.push(`Total da etapa: ${formatarMoeda(completa.totais.total)}`)
  return linhas
}

export function textoDaEtapa(base: BaseDados, obra: Obra, etapaId: string, incluirEmAndamento: boolean, emitidoEm: string): string {
  const etapa = base.etapas.find((item) => item.id === etapaId)
  const corpo = linhasDaEtapa(base, etapaId, incluirEmAndamento)
  return [`Orçamento da etapa: ${etapa?.nome ?? ''}`, `${[obra.nome, nomeDaEmpresa(base)].filter(Boolean).join(' · ')} · ${formatarDataIso(emitidoEm)}`, '', ...(corpo.length ? corpo : ['Esta etapa ainda não tem orçamento.'])].join('\n')
}

export function textoDaObra(base: BaseDados, obra: Obra, emitidoEm: string): string {
  const resumo = resumoDaObra(base, obra.id)
  const orcadas = resumo.etapas.filter((item) => item.grupos.some((grupo) => grupo.vigente))
  const linhas = [`Orçamento da obra: ${obra.nome}`, `${nomeDaEmpresa(base) ? `${nomeDaEmpresa(base)} · ` : ''}${formatarDataIso(emitidoEm)}`, `${resumo.etapasOrcadas} de ${resumo.etapasTotal} etapas orçadas (só o aprovado)`, '']
  for (const item of orcadas) linhas.push(`== ${item.etapa.nome} ==`, ...linhasDaEtapa(base, item.etapa.id, false), '')
  linhas.push(`TOTAL DA OBRA: ${formatarMoeda(resumo.totalAprovado)}`)
  return linhas.join('\n')
}
