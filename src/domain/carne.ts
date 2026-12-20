import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { credorPadraoDoExtra, dadosParaPagamento, enderecoDaEmpresa } from '@/domain/empresas'
import { formatarCnpj, formatarCpf } from '@/domain/pessoa'
import type { BaseDados } from '@/domain/tipos'
import { compradoresDaVenda, tituloDaUnidade } from '@/domain/vendas'
import { enderecoDaObra } from '@/domain/contratoDivida'

export type Carne = {
  credor: string
  devedores: string[]
  imovel: string
  total: string
  pagamento: string
  atraso: string
  linhas: { numero: number; vencimento: string; valor: string; situacao: string }[]
  aPagar: string
}

export type CarnePreparado = { ok: true; carne: Carne; avisos: string[] } | { ok: false; faltas: string[] }

/** O cronograma que o cliente leva: parcelas, datas, valores, como pagar e o que acontece no atraso. */
export function montarCarne(base: BaseDados, vendaId: string): CarnePreparado {
  const venda = base.vendasUnidade.find((item) => item.id === vendaId)
  const unidade = base.unidades.find((item) => item.id === venda?.unidadeId)
  const obra = base.obras.find((item) => item.id === venda?.obraId)
  if (!venda || !unidade || !obra) return { ok: false, faltas: ['Venda não encontrada.'] }
  const extra = venda.extraDoCliente
  if (!extra || extra.parcelas.length === 0) return { ok: false, faltas: ['Valor extra do cliente com as parcelas (cartão Valor extra do cliente).'] }
  const compradores = compradoresDaVenda(venda)
  const empresa = base.empresas.find((item) => item.id === (extra.credorId ?? credorPadraoDoExtra(base, obra)))
  const faltas: string[] = []
  if (compradores.length === 0) faltas.push('Dados do comprador (etapa Contrato assinado).')
  if (!empresa) faltas.push('Empresa que recebe (cartão Valor extra do cliente, ou empresa da obra).')
  if (faltas.length > 0 || !empresa) return { ok: false, faltas }

  const avisos: string[] = []
  const pagamento = dadosParaPagamento(empresa, empresa.contas.find((item) => item.id === extra.contaId))
  if (!pagamento) avisos.push('Sem conta de recebimento escolhida no valor extra: o carnê sai sem os dados para pagar.')
  const parcelas = [...extra.parcelas].sort((a, b) => a.numero - b.numero)
  const aPagar = parcelas.filter((p) => !p.recebidaEm && !p.baixa).reduce((total, p) => total + p.valor, 0)
  const percentual = (n: number | null) => (n === null ? '' : `${String(n).replace('.', ',')}%`)
  const atraso = [extra.multaPercentual !== null ? `multa de ${percentual(extra.multaPercentual)}` : '', extra.jurosMensalPercentual !== null ? `juros de ${percentual(extra.jurosMensalPercentual)} ao mês` : ''].filter(Boolean).join(' e ')
  return {
    ok: true,
    avisos,
    carne: {
      credor: `${empresa.razaoSocial}, CNPJ ${formatarCnpj(empresa.cnpj)}${enderecoDaEmpresa(empresa) ? `, ${enderecoDaEmpresa(empresa)}` : ''}`,
      devedores: compradores.map((c) => `${c.nome} (CPF ${formatarCpf(c.cpf)})`),
      imovel: `${tituloDaUnidade(unidade)}, ${enderecoDaObra(obra)}`,
      total: formatarMoeda(extra.valor),
      pagamento,
      atraso: atraso ? `Em caso de atraso: ${atraso}, além de atualização monetária.` : '',
      linhas: parcelas.map((p) => ({ numero: p.numero, vencimento: formatarDataIso(p.vencimento), valor: formatarMoeda(p.valor), situacao: p.recebidaEm ? `Paga em ${formatarDataIso(p.recebidaEm)}` : p.baixa ? 'Baixada' : 'A pagar' })),
      aPagar: formatarMoeda(aPagar),
    },
  }
}

const escapar = (texto: string) => texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function carneEmHtml(carne: Carne): string {
  const TAMANHO_DO_BLOCO = 8
  const tabelas: string[] = []
  for (let inicio = 0; inicio < carne.linhas.length; inicio += TAMANHO_DO_BLOCO) {
    const cabecalho = inicio === 0 ? '<thead><tr><th>Parcela</th><th>Vencimento</th><th>Valor</th><th>Situação</th><th>Visto</th></tr></thead>' : ''
    const linhas = carne.linhas.slice(inicio, inicio + TAMANHO_DO_BLOCO).map((l) => `<tr><td>${l.numero}</td><td>${escapar(l.vencimento)}</td><td>${escapar(l.valor)}</td><td>${escapar(l.situacao)}</td><td></td></tr>`).join('')
    tabelas.push(`<table class="parcelas"><colgroup><col style="width:12%"/><col style="width:22%"/><col style="width:22%"/><col style="width:26%"/><col style="width:18%"/></colgroup>${cabecalho}<tbody>${linhas}</tbody></table>`)
  }
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><style>
@page { size: A4; margin: 20mm; }
body { font-family: 'Times New Roman', serif; font-size: 11pt; line-height: 1.4; color: #000; }
h1 { text-align: center; font-size: 15pt; margin: 0 0 12pt; }
h3 { font-size: 11pt; margin: 12pt 0 3pt; text-transform: uppercase; }
p { margin: 0 0 4pt; }
.caixa { border: 1px solid #000; padding: 6pt 8pt; margin: 8pt 0; }
.tabela { margin: 6pt 0 10pt; }
table.parcelas { width: 100%; table-layout: fixed; margin: 0; border-collapse: collapse; font-size: 10.5pt; page-break-inside: avoid; break-inside: avoid; }
table.parcelas ~ table.parcelas { margin-top: -1px; }
.parcelas th, .parcelas td { border: 1px solid #000; padding: 3pt 6pt; text-align: center; height: 15pt; }
.rodape { margin-top: 10pt; font-size: 10pt; }
</style></head><body>
<h1>CRONOGRAMA DE PAGAMENTO</h1>
<h3>Credor</h3><p>${escapar(carne.credor)}</p>
<h3>${carne.devedores.length > 1 ? 'Devedores' : 'Devedor'}</h3>${carne.devedores.map((d) => `<p>${escapar(d)}</p>`).join('')}
<h3>Imóvel</h3><p>${escapar(carne.imovel)}</p>
<h3>Valor confessado</h3><p>${escapar(carne.total)}${carne.linhas.length > 0 ? ` em ${carne.linhas.length} parcelas` : ''}</p>
${carne.pagamento ? `<h3>Como pagar</h3><div class="caixa">${escapar(carne.pagamento)}</div>` : ''}
<h3>Parcelas</h3>
<div class="tabela">${tabelas.join('')}</div>
<p><strong>Falta pagar: ${escapar(carne.aPagar)}</strong></p>
${carne.atraso ? `<p class="rodape">${escapar(carne.atraso)}</p>` : ''}
<p class="rodape">Guarde este cronograma. Em caso de dúvida, procure o credor.</p>
</body></html>`
}
