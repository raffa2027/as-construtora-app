import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { credorPadraoDoExtra, dadosParaPagamento, enderecoDaEmpresa, comarcaDaObra, honorariosDoContrato, configuracaoDeVendas } from '@/domain/empresas'
import { formatarCnpj, formatarCpf } from '@/domain/pessoa'
import type { BaseDados, ClienteDaVenda, Obra, VendaUnidade } from '@/domain/tipos'
import { compradoresDaVenda, tituloDaUnidade } from '@/domain/vendas'

export { MARCADORES_DO_CONTRATO, marcadoresDesconhecidos } from '@/domain/marcadoresContrato'

// ------------------------------------------------------------- valor por extenso

const UNIDADES = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
const CENTENAS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos']

function ate999(n: number): string {
  if (n === 100) return 'cem'
  const partes: string[] = []
  const c = Math.floor(n / 100)
  const resto = n % 100
  if (c > 0) partes.push(CENTENAS[c]!)
  if (resto > 0) {
    if (resto < 20) partes.push(UNIDADES[resto]!)
    else {
      const d = Math.floor(resto / 10)
      const u = resto % 10
      partes.push(u > 0 ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d]!)
    }
  }
  return partes.join(' e ')
}

export function inteiroPorExtenso(n: number): string {
  if (n === 0) return 'zero'
  const grupos: { valor: number; texto: string }[] = []
  const bilhoes = Math.floor(n / 1e9)
  const milhoes = Math.floor((n % 1e9) / 1e6)
  const milhares = Math.floor((n % 1e6) / 1e3)
  const unidades = n % 1e3
  if (bilhoes > 0) grupos.push({ valor: bilhoes, texto: `${ate999(bilhoes)} ${bilhoes === 1 ? 'bilhão' : 'bilhões'}` })
  if (milhoes > 0) grupos.push({ valor: milhoes, texto: `${ate999(milhoes)} ${milhoes === 1 ? 'milhão' : 'milhões'}` })
  if (milhares > 0) grupos.push({ valor: milhares, texto: milhares === 1 ? 'mil' : `${ate999(milhares)} mil` })
  if (unidades > 0) grupos.push({ valor: unidades, texto: ate999(unidades) })
  if (grupos.length === 1) return grupos[0]!.texto
  const ultimo = grupos[grupos.length - 1]!
  const ligaComE = ultimo.valor < 100 || ultimo.valor % 100 === 0
  const antes = grupos.slice(0, -1).map((item) => item.texto).join(', ')
  return ligaComE ? `${antes} e ${ultimo.texto}` : `${antes}, ${ultimo.texto}`
}

/** "R$ 14.400,00 (quatorze mil e quatrocentos reais)". */
export function valorPorExtenso(valor: number): string {
  const centavosTotais = Math.round(valor * 100)
  const reais = Math.floor(centavosTotais / 100)
  const centavos = centavosTotais % 100
  const partes: string[] = []
  if (reais > 0) {
    const redondoEmMilhao = reais % 1e6 === 0
    partes.push(`${inteiroPorExtenso(reais)}${redondoEmMilhao ? ' de' : ''} ${reais === 1 ? 'real' : 'reais'}`)
  }
  if (centavos > 0) partes.push(`${inteiroPorExtenso(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`)
  if (partes.length === 0) partes.push('zero reais')
  return `${formatarMoeda(valor)} (${partes.join(' e ')})`
}

// ------------------------------------------------------------- modelo

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "Luziânia-GO, 20 de dezembro de 2026." */
export function cidadeEData(obra: Pick<Obra, 'cidade' | 'uf'>, iso: string): string {
  const data = new Date(`${iso}T12:00:00`)
  return `${obra.cidade}${obra.uf ? `-${obra.uf}` : ''}, ${data.getDate()} de ${MESES[data.getMonth()]} de ${data.getFullYear()}.`
}

const SO_COM_DOIS = '[só com 2 devedores]'

export const MODELO_PADRAO_DO_CONTRATO = `# CONTRATO DE CONFISSÃO DE DÍVIDA

{{TITULO_DOS_DEVEDORES}}: {{DEVEDORES}}, doravante simplesmente denominado {{DEVEDOR}}.

CREDOR: {{CREDOR}}, doravante simplesmente denominada CREDOR, ajustam entre si o presente Contrato de Confissão de Dívida, que se regerá pelas cláusulas seguintes e pelas condições descritas no presente.

Cláusula Primeira – Através do presente, reconhece expressamente o {{DEVEDOR}} que possui uma dívida a ser paga ao CREDOR, consubstanciada no montante total de {{VALOR_TOTAL}}, e que quitará este valor conforme as condições previstas neste contrato.

Parágrafo primeiro – O {{DEVEDOR}} neste ato declara que o débito total será pago, inteiramente nos termos do presente instrumento, em {{QUANTIDADE_DE_PARCELAS}} parcelas, com vencimento da primeira em {{PRIMEIRO_VENCIMENTO}} e das demais subsequentes, conforme a tabela abaixo:

{{TABELA_DE_PARCELAS}}

Cláusula Segunda – O crédito que o CREDOR possui contra o {{DEVEDOR}} é originário da venda do imóvel constituído por {{IMOVEL}}, com as demais descrições e características contidas na matrícula nº {{MATRICULA}} do {{CARTORIO}}.

Cláusula Terceira – O não pagamento, conforme acima citado, fará com que o {{DEVEDOR}} incorra em mora, sujeitando-se desta forma a protesto dos títulos emitidos conforme as condições aqui estabelecidas, ou ainda a inclusão dos registros nos órgãos restritivos de crédito, cobranças extrajudiciais ou judiciais que se fizerem necessárias, independentemente de notificação. Incidirá também a cobrança de multa moratória de {{MULTA}} sobre o total do débito existente à época, juros de {{JUROS}} ao mês, atualização monetária e honorários advocatícios, estes na base de {{HONORARIOS}}.

Cláusula Quarta – O presente contrato passa a vigorar entre as partes a partir da assinatura do mesmo.

Cláusula Quinta – Com o cumprimento do pagamento do presente acordo, as partes se darão mútua e recíproca quitação, para nada mais reclamar uma da outra, especialmente no que tange ao débito objeto da presente confissão de dívida.

Cláusula Sexta – Serão consideradas como verdadeiras as assinaturas e declarações constantes no presente contrato, sujeitando-se às penalidades previstas no Código Civil.

Cláusula Sétima – O presente é realizado em caráter irrevogável, irretratável e intransferível, o qual obriga as partes a cumpri-lo, a qualquer título, bem como seus herdeiros e sucessores.

Cláusula Oitava – Para dirimir quaisquer controvérsias oriundas do presente contrato, as partes elegem o foro da comarca de {{COMARCA}}.

${SO_COM_DOIS} Cláusula Nona – Os DEVEDORES respondem de forma solidária pela totalidade da dívida confessada neste instrumento, podendo o CREDOR exigir de qualquer um deles o pagamento integral.

Por estarem assim justos e contratados, firmam o presente instrumento, em duas vias de igual teor, juntamente com duas testemunhas.

{{CIDADE_E_DATA}}

{{ASSINATURAS}}
`

/** O modelo que vale: o editado nas configurações de vendas, ou o padrão. */
export const modeloDoContrato = (base: Pick<BaseDados, 'configuracoesVendas'>): string => configuracaoDeVendas(base).modeloDoContrato?.trim() || MODELO_PADRAO_DO_CONTRATO

// ------------------------------------------------------------- dados


export function enderecoDaObra(obra: Pick<Obra, 'endereco' | 'numero' | 'quadra' | 'lote' | 'bairro' | 'cidade' | 'uf' | 'cep'>): string {
  const rua = [obra.endereco, obra.numero].filter(Boolean).join(', ')
  return [rua, obra.quadra ? `quadra ${obra.quadra}` : '', obra.lote ? `lote ${obra.lote}` : '', obra.bairro, [obra.cidade, obra.uf].filter(Boolean).join('-')].filter(Boolean).join(', ')
}

function qualificacao(c: ClienteDaVenda): string {
  return `${c.nome.toUpperCase()}, ${c.nacionalidade}, ${c.estadoCivil}, ${c.profissao}, portador(a) da CI nº ${c.identidade} e do CPF nº ${formatarCpf(c.cpf)}, residente e domiciliado(a) em ${c.endereco}`
}

export type TextoDoContrato = {
  /** Parágrafos, na ordem. `tabela` e `assinaturas` pedem desenho próprio no PDF. */
  blocos: ({ tipo: 'titulo' | 'paragrafo'; texto: string } | { tipo: 'tabela'; linhas: { numero: number; vencimento: string; valor: string }[] } | { tipo: 'assinaturas'; credor: string; devedores: { nome: string; identidade: string; cpf: string }[] })[]
}

/** Preenche o modelo com os dados da venda. Se faltar algum dado do contrato, devolve a lista do que falta, sem gerar nada pela metade. */
export function montarContrato(base: BaseDados, vendaId: string, hoje: string): { ok: true; contrato: TextoDoContrato } | { ok: false; faltas: string[] } {
  const venda: VendaUnidade | undefined = base.vendasUnidade.find((item) => item.id === vendaId)
  if (!venda) return { ok: false, faltas: ['Venda não encontrada.'] }
  const unidade = base.unidades.find((item) => item.id === venda.unidadeId)
  const obra = base.obras.find((item) => item.id === venda.obraId)
  if (!unidade || !obra) return { ok: false, faltas: ['Unidade ou obra não encontrada.'] }
  const faltas: string[] = []
  const extra = venda.extraDoCliente
  if (!extra || extra.parcelas.length === 0) faltas.push('Valor extra do cliente com as parcelas (cartão Valor extra do cliente).')
  const compradores = compradoresDaVenda(venda)
  if (compradores.length === 0) faltas.push('Dados do comprador (etapa Contrato assinado).')
  compradores.forEach((c, i) => {
    const quem = compradores.length > 1 ? `${i + 1}º comprador (${c.nome})` : `Comprador ${c.nome}`
    const campos: [string, string | undefined][] = [['nacionalidade', c.nacionalidade], ['estado civil', c.estadoCivil], ['profissão', c.profissao], ['identidade', c.identidade], ['endereço onde mora', c.endereco]]
    const vazios = campos.filter(([, valor]) => !valor?.trim()).map(([nome]) => nome)
    if (vazios.length > 0) faltas.push(`${quem}: falta ${vazios.join(', ')}.`)
  })
  const empresa = base.empresas.find((item) => item.id === (extra?.credorId ?? credorPadraoDoExtra(base, obra)))
  if (!empresa) faltas.push('Empresa responsável pela obra (Dados da obra).')
  else if (!enderecoDaEmpresa(empresa)) faltas.push(`Endereço da sede de ${empresa.razaoSocial} (menu Financeiro > Empresas e contas).`)
  const matricula = base.matriculasUnidade.find((item) => item.unidadeId === unidade.id)
  if (!matricula) faltas.push('Matrícula do imóvel (aba Imóvel).')
  if (!(obra.endereco ?? '').trim()) faltas.push('Endereço da obra (Dados da obra).')
  if (!(obra.cidade ?? '').trim()) faltas.push('Cidade da obra (Dados da obra), usada na data do contrato.')
  const pagamento = empresa ? dadosParaPagamento(empresa, empresa.contas.find((item) => item.id === extra?.contaId)) : ''
  if (!pagamento && modeloDoContrato(base).includes('{{DADOS_PARA_PAGAMENTO}}')) faltas.push('Conta de recebimento do credor (cartão Valor extra do cliente).')
  if (extra && (extra.jurosMensalPercentual === null || extra.multaPercentual === null)) faltas.push('Juros e multa por atraso (cartão Valor extra do cliente).')
  if (faltas.length > 0 || !extra || !empresa || !matricula) return { ok: false, faltas }

  const parcelas = [...extra.parcelas].sort((a, b) => a.numero - b.numero)
  const percentual = (n: number) => `${String(n).replace('.', ',')}%`
  const hojeData = new Date(`${hoje}T12:00:00`)
  const valores: Record<string, string> = {
    DEVEDOR: 'DEVEDOR',
    TITULO_DOS_DEVEDORES: compradores.length > 1 ? 'DEVEDORES' : 'DEVEDOR',
    DEVEDORES: compradores.map(qualificacao).join(', e '),
    CREDOR: `${empresa.razaoSocial.toUpperCase()}, inscrita no CNPJ nº ${formatarCnpj(empresa.cnpj)}, com sua sede em ${enderecoDaEmpresa(empresa)}`,
    VALOR_TOTAL: valorPorExtenso(extra.valor),
    QUANTIDADE_DE_PARCELAS: String(parcelas.length),
    PRIMEIRO_VENCIMENTO: formatarDataIso(parcelas[0]!.vencimento),
    IMOVEL: `${tituloDaUnidade(unidade)}, localizado em ${enderecoDaObra(obra)}`,
    MATRICULA: matricula.numero,
    CARTORIO: matricula.cartorio,
    MULTA: percentual(extra.multaPercentual!),
    JUROS: percentual(extra.jurosMensalPercentual!),
    HONORARIOS: percentual(honorariosDoContrato(base)),
    COMARCA: comarcaDaObra(base, obra),
    DADOS_PARA_PAGAMENTO: pagamento,
    CIDADE_E_DATA: `${obra.cidade}${obra.uf ? `-${obra.uf}` : ''}, ${hojeData.getDate()} de ${MESES[hojeData.getMonth()]} de ${hojeData.getFullYear()}.`,
  }
  const blocos: TextoDoContrato['blocos'] = []
  const paragrafos = modeloDoContrato(base).replace(/\r/g, '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  for (let texto of paragrafos) {
    if (texto.startsWith(SO_COM_DOIS)) {
      if (compradores.length < 2) continue
      texto = texto.slice(SO_COM_DOIS.length).trim()
    }
    if (texto.startsWith('# ')) { blocos.push({ tipo: 'titulo', texto: texto.slice(2).trim() }); continue }
    if (texto === '{{TABELA_DE_PARCELAS}}') {
      blocos.push({ tipo: 'tabela', linhas: parcelas.map((p) => ({ numero: p.numero, vencimento: formatarDataIso(p.vencimento), valor: formatarMoeda(p.valor) })) })
      continue
    }
    if (texto === '{{ASSINATURAS}}') {
      blocos.push({ tipo: 'assinaturas', credor: `${empresa.razaoSocial} · CNPJ ${formatarCnpj(empresa.cnpj)}`, devedores: compradores.map((c) => ({ nome: c.nome.toUpperCase(), identidade: c.identidade ?? '', cpf: formatarCpf(c.cpf) })) })
      continue
    }
    blocos.push({ tipo: 'paragrafo', texto: texto.replace(/\{\{\s*([A-Za-z_]+)\s*\}\}/g, (inteiro, nome: string) => valores[nome] ?? inteiro) })
  }
  return { ok: true, contrato: { blocos } }
}

const escapar = (texto: string) => texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** O contrato como página HTML pronta para virar PDF (A4, fonte com serifa). */
export function contratoEmHtml(contrato: TextoDoContrato): string {
  const corpo = contrato.blocos.map((bloco) => {
    if (bloco.tipo === 'titulo') return `<h1>${escapar(bloco.texto)}</h1>`
    if (bloco.tipo === 'paragrafo') return `<p>${escapar(bloco.texto).replace(/\n/g, '<br/>')}</p>`
    if (bloco.tipo === 'tabela') {
      // Blocos curtos e fechados: a página nunca corta uma linha, e a última linha de cada página sempre fecha com a sua borda.
      const TAMANHO_DO_BLOCO = 6
      const blocos: string[] = []
      for (let inicio = 0; inicio < bloco.linhas.length; inicio += TAMANHO_DO_BLOCO) {
        const cabecalho = inicio === 0 ? '<thead><tr><th>Parcela</th><th>Vencimento</th><th>Valor</th></tr></thead>' : ''
        const linhas = bloco.linhas.slice(inicio, inicio + TAMANHO_DO_BLOCO).map((l) => `<tr><td>${l.numero}</td><td>${escapar(l.vencimento)}</td><td>${escapar(l.valor)}</td></tr>`).join('')
        blocos.push(`<table class="parcelas"><colgroup><col style="width:20%"/><col style="width:45%"/><col style="width:35%"/></colgroup>${cabecalho}<tbody>${linhas}</tbody></table>`)
      }
      return `<div class="tabela">${blocos.join('')}</div>`
    }
    if (bloco.tipo !== 'assinaturas') return ''
    const linhaDe = (titulo: string, detalhe: string[]) => `<div class="assina"><div class="linha"></div><strong>${escapar(titulo)}</strong>${detalhe.map((d) => `<div>${escapar(d)}</div>`).join('')}</div>`
    return `<div class="assinaturas">${linhaDe('CREDOR', [bloco.credor])}${bloco.devedores.map((d) => linhaDe(`DEVEDOR: ${d.nome}`, [`CI: ${d.identidade}`, `CPF: ${d.cpf}`])).join('')}${linhaDe('TESTEMUNHA', ['Nome:', 'CI:', 'CPF:'])}${linhaDe('TESTEMUNHA', ['Nome:', 'CI:', 'CPF:'])}</div>`
  }).join('\n')
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><style>
@page { size: A4; margin: 22mm 20mm; }
body { font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.45; color: #000; }
h1 { text-align: center; font-size: 14pt; margin: 0 0 18pt; }
p { text-align: justify; margin: 0 0 10pt; }
.tabela { margin: 4pt 0 12pt; }
table.parcelas { width: 70%; table-layout: fixed; margin: 0 auto; border-collapse: collapse; font-size: 11pt; page-break-inside: avoid; break-inside: avoid; }
table.parcelas ~ table.parcelas { margin-top: -1px; }
.parcelas th, .parcelas td { border: 1px solid #000; padding: 3pt 8pt; text-align: center; }
.assinaturas { margin-top: 26pt; display: block; }
.assina { display: inline-block; vertical-align: top; width: 46%; margin: 0 2% 26pt 0; font-size: 11pt; page-break-inside: avoid; }
.linha { border-top: 1px solid #000; margin-top: 34pt; margin-bottom: 4pt; }
</style></head><body>${corpo}</body></html>`
}
