import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { cidadeEData, valorPorExtenso } from '@/domain/contratoDivida'
import { comarcaDaObra, configuracaoDeVendas, credorPadraoDoExtra } from '@/domain/empresas'
import { formatarCnpj, formatarCpf } from '@/domain/pessoa'
import type { BaseDados } from '@/domain/tipos'
import { compradoresDaVenda } from '@/domain/vendas'

export { MARCADORES_DA_PROMISSORIA } from '@/domain/marcadoresContrato'

/** Quantas notas cabem numa folha A4. */
export const NOTAS_POR_FOLHA = 4

export const MODELO_PADRAO_DA_PROMISSORIA = `# NOTA PROMISSÓRIA Nº {{NUMERO}}

Vencimento: {{VENCIMENTO}}        Valor: {{VALOR_NUMERICO}}

No vencimento acima, pagarei por esta única via de NOTA PROMISSÓRIA a {{CREDOR}}, ou à sua ordem, a quantia de {{VALOR}}, em moeda corrente nacional, pagável em {{PRACA}}.

Emitente: {{EMITENTES}}.

{{CIDADE_E_DATA}}

{{ASSINATURAS}}
`

/** O modelo que vale: o editado nas configurações de vendas, ou o padrão. */
export const modeloDaPromissoria = (base: Pick<BaseDados, 'configuracoesVendas'>): string => configuracaoDeVendas(base).modeloDaPromissoria?.trim() || MODELO_PADRAO_DA_PROMISSORIA

export type NotaPromissoria = {
  titulo: string
  paragrafos: string[]
  /** Nomes de quem assina (uma linha para cada). */
  assinantes: string[]
}

export type PromissoriasPreparadas = { ok: true; notas: NotaPromissoria[] } | { ok: false; faltas: string[] }

/** Uma nota por parcela escolhida: o vencimento é o da parcela e a data de baixo, com a cidade da obra, é a da assinatura. Se faltar dado de quem emite ou de quem recebe, devolve a lista do que falta. */
export function montarPromissorias(base: BaseDados, vendaId: string, parcelaIds: string[], assinaturaIso: string): PromissoriasPreparadas {
  const venda = base.vendasUnidade.find((item) => item.id === vendaId)
  if (!venda) return { ok: false, faltas: ['Venda não encontrada.'] }
  const obra = base.obras.find((item) => item.id === venda.obraId)
  const extra = venda.extraDoCliente
  if (!obra) return { ok: false, faltas: ['Obra não encontrada.'] }
  if (!extra || extra.parcelas.length === 0) return { ok: false, faltas: ['Valor extra do cliente com as parcelas (cartão Valor extra do cliente).'] }
  const faltas: string[] = []
  const compradores = compradoresDaVenda(venda)
  if (compradores.length === 0) faltas.push('Dados do comprador (etapa Contrato assinado).')
  compradores.forEach((c, i) => {
    const quem = compradores.length > 1 ? `${i + 1}º comprador` : 'Comprador'
    if (!c.nome?.trim()) faltas.push(`${quem}: falta o nome.`)
    if (!(c.cpf ?? '').replace(/\D/g, '')) faltas.push(`${quem}${c.nome ? ` (${c.nome})` : ''}: falta o CPF.`)
    if (!c.endereco?.trim()) faltas.push(`${compradores.length > 1 ? `${i + 1}º comprador (${c.nome})` : `Comprador ${c.nome}`}: falta o endereço onde mora.`)
  })
  const empresa = base.empresas.find((item) => item.id === (extra.credorId ?? credorPadraoDoExtra(base, obra)))
  if (!empresa) faltas.push('Empresa que recebe (cartão Valor extra do cliente, ou empresa da obra).')
  else if (!empresa.cnpj.replace(/\D/g, '')) faltas.push(`CNPJ de ${empresa.razaoSocial} (menu Financeiro > Empresas e contas).`)
  if (!comarcaDaObra(base, obra).trim()) faltas.push('Comarca do contrato (Dados da obra ou Configurações de vendas), usada como praça de pagamento.')
  const escolhidas = [...extra.parcelas].sort((a, b) => a.numero - b.numero).filter((p) => parcelaIds.includes(p.id))
  if (escolhidas.length === 0) faltas.push('Escolha ao menos uma parcela.')
  if (!(obra.cidade ?? '').trim()) faltas.push('Cidade da obra (Dados da obra), usada na data das notas.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(assinaturaIso)) faltas.push('Data da assinatura válida.')
  if (faltas.length > 0 || !empresa) return { ok: false, faltas }

  const total = extra.parcelas.length
  const emitentes = compradores.map((c) => `${c.nome.toUpperCase()}, CPF nº ${formatarCpf(c.cpf)}, residente em ${c.endereco}`).join('; e ')
  const modelo = modeloDaPromissoria(base).replace(/\r/g, '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const notas = escolhidas.map((parcela): NotaPromissoria => {
    const valores: Record<string, string> = {
      NUMERO: `${parcela.numero}/${total}`,
      VENCIMENTO: formatarDataIso(parcela.vencimento),
      VALOR_NUMERICO: formatarMoeda(parcela.valor),
      VALOR: valorPorExtenso(parcela.valor),
      CREDOR: `${empresa.razaoSocial.toUpperCase()}, CNPJ nº ${formatarCnpj(empresa.cnpj)}`,
      EMITENTES: emitentes,
      PRACA: comarcaDaObra(base, obra),
      CIDADE_E_DATA: cidadeEData(obra, assinaturaIso),
    }
    const preencher = (texto: string) => texto.replace(/\{\{\s*([A-Za-z_]+)\s*\}\}/g, (inteiro, nome: string) => valores[nome] ?? inteiro)
    let titulo = ''
    const paragrafos: string[] = []
    for (const bloco of modelo) {
      if (bloco.startsWith('# ')) { titulo = preencher(bloco.slice(2).trim()); continue }
      if (bloco === '{{ASSINATURAS}}') continue
      paragrafos.push(preencher(bloco))
    }
    return { titulo, paragrafos, assinantes: modelo.includes('{{ASSINATURAS}}') ? compradores.map((c) => c.nome.toUpperCase()) : [] }
  })
  return { ok: true, notas }
}

const escapar = (texto: string) => texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** As notas em folhas A4, quatro por folha, com linha de corte entre elas. */
/** `ampliar` compensa o iPhone, que imprime o conteúdo em cerca de 83% do tamanho previsto: lá usa-se 1,18. */
export function promissoriasEmHtml(notas: NotaPromissoria[], ampliar = 1): string {
  const caixa = (nota: NotaPromissoria) => `<div class="nota">${nota.titulo ? `<h2>${escapar(nota.titulo)}</h2>` : ''}${nota.paragrafos.map((p) => `<p>${escapar(p).replace(/ {2,}/g, (m) => '&nbsp;'.repeat(m.length))}</p>`).join('')}${nota.assinantes.length > 0 ? `<div class="assinantes">${nota.assinantes.map((nome) => `<div class="assina"><div class="linha"></div>${escapar(nome)}</div>`).join('')}</div>` : ''}</div>`
  const folhas: string[] = []
  for (let i = 0; i < notas.length; i += NOTAS_POR_FOLHA) {
    folhas.push(`<div class="folha">${notas.slice(i, i + NOTAS_POR_FOLHA).map(caixa).join('')}</div>`)
  }
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/><style>
@page { size: A4; margin: 6mm; }
body { font-family: 'Times New Roman', serif; font-size: 9.5pt; line-height: 1.25; color: #000; margin: 0; }
.folha { page-break-after: always; break-after: page; }
.folha:last-child { page-break-after: auto; break-after: auto; }
.nota { box-sizing: border-box; height: 70mm; padding: 4mm 6mm 3mm; border-bottom: 1px dashed #000; overflow: hidden; page-break-inside: avoid; break-inside: avoid; }
.folha .nota:last-child { border-bottom: 0; }
h2 { text-align: center; font-size: 11pt; margin: 0 0 2mm; }
p { text-align: justify; margin: 0 0 1.8mm; }
.assinantes { margin-top: 11mm; }
.assina { display: inline-block; width: 46%; margin-right: 3%; text-align: center; font-size: 9pt; vertical-align: top; }
.linha { border-top: 1px solid #000; margin-bottom: 1mm; }
</style></head><body${ampliar !== 1 ? ` style="zoom: ${ampliar}"` : ''}>${folhas.join('\n')}</body></html>`
}
