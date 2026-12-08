import { abrirXlsx, linhasDaAba, type Xlsx } from '@/domain/sinapi/planilha'

/**
 * Importação da tabela SINAPI (arquivo "SINAPI_Referência_AAAA_MM.xlsx", da Caixa).
 * Fica só Goiás, na versão com desoneração: abas ICD (insumos), CCD (composições) e Analítico (itens de cada composição).
 * Cada composição é aberta até os insumos, para separar o que é material, mão de obra e equipamento.
 */

export const UF = 'GO'
export const ABAS = { insumos: 'ICD', composicoes: 'CCD', analitico: 'Analítico' } as const

export type ItemSinapi = {
  tipo: 'insumo' | 'composicao'
  codigo: string
  descricao: string
  unidade: string
  /** Classe do insumo (MATERIAL, MAO DE OBRA...) ou grupo da composição. */
  classe: string
  /** Preço do insumo ou custo oficial da composição, em Goiás. Nulo quando a Caixa não divulgou. */
  preco: number | null
  /** Divisão do custo, calculada a partir dos insumos. Para insumo, o preço inteiro vai na parte da sua classe. */
  material: number
  maoDeObra: number
  equipamento: number
  outros: number
  /** Quantos itens da composição estão sem preço em Goiás (a divisão fica menor que o custo oficial). */
  itensSemPreco: number
}

export type Referencia = {
  /** "2026-10" */
  mes: string
  uf: string
  itens: ItemSinapi[]
}

export class ErroDeFormato extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = 'ErroDeFormato'
  }
}

export function normalizar(texto: string | undefined): string {
  return (texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

function numero(texto: string | undefined): number | null {
  if (texto === undefined) return null
  const valor = Number(texto)
  return Number.isFinite(valor) ? valor : null
}

function ehCodigo(texto: string | undefined): texto is string {
  return texto !== undefined && /^\d+$/.test(texto.trim())
}

function mesDe(texto: string | undefined): string | null {
  const achado = /^(\d{1,2})\/(\d{4})$/.exec((texto ?? '').trim())
  return achado ? `${achado[2]}-${achado[1].padStart(2, '0')}` : null
}

function colunaDe(celulas: Record<number, string>, nome: string): number | null {
  for (const [indice, valor] of Object.entries(celulas)) if (normalizar(valor) === nome) return Number(indice)
  return null
}

function exigir(valor: number | null, mensagem: string): number {
  if (valor === null) throw new ErroDeFormato(mensagem)
  return valor
}

type Insumo = { codigo: string; descricao: string; unidade: string; classe: string; preco: number | null }
type Cabecalho = { codigo: string; descricao: string; unidade: string; grupo: string; custo: number | null }
type ItemAnalitico = { tipo: 'insumo' | 'composicao'; codigo: string; coeficiente: number }

function lerInsumos(xml: string, textos: string[]): { mes: string; insumos: Insumo[] } {
  let mes: string | null = null
  let cols: { classe: number; codigo: number; descricao: number; unidade: number; preco: number } | null = null
  const insumos: Insumo[] = []
  for (const linha of linhasDaAba(xml, textos)) {
    const c = linha.celulas
    if (!cols) {
      if (normalizar(c[0]) === 'mes de referencia:') mes = mesDe(c[1])
      if (normalizar(c[0]) === 'classificacao') {
        cols = {
          classe: 0,
          codigo: exigir(colunaDe(c, 'codigo do insumo'), 'Na aba de insumos não achei a coluna "Código do Insumo".'),
          descricao: exigir(colunaDe(c, 'descricao do insumo'), 'Na aba de insumos não achei a coluna "Descrição do Insumo".'),
          unidade: exigir(colunaDe(c, 'unidade'), 'Na aba de insumos não achei a coluna "Unidade".'),
          preco: exigir(colunaDe(c, UF.toLowerCase()), `Na aba de insumos não achei a coluna de preços de ${UF}.`),
        }
      }
      continue
    }
    if (!ehCodigo(c[cols.codigo])) continue
    insumos.push({
      codigo: c[cols.codigo].trim().replace(/^0+(?=\d)/, ''),
      descricao: c[cols.descricao] ?? '',
      unidade: c[cols.unidade] ?? '',
      classe: c[cols.classe] ?? '',
      preco: numero(c[cols.preco]),
    })
  }
  if (!mes) throw new ErroDeFormato('Na aba de insumos não achei o "Mês de Referência".')
  if (!cols) throw new ErroDeFormato('Na aba de insumos não achei a linha de títulos (Classificação, Código do Insumo...).')
  return { mes, insumos }
}

function lerComposicoes(xml: string, textos: string[]): { mes: string; composicoes: Cabecalho[] } {
  let mes: string | null = null
  let colunaUf: number | null = null
  let cols: { grupo: number; codigo: number; descricao: number; unidade: number } | null = null
  const composicoes: Cabecalho[] = []
  for (const linha of linhasDaAba(xml, textos)) {
    const c = linha.celulas
    if (!cols) {
      if (normalizar(c[0]) === 'mes de referencia:') mes = mesDe(c[1])
      const uf = colunaDe(c, UF.toLowerCase())
      if (colunaUf === null && uf !== null && colunaDe(c, 'ac') !== null) colunaUf = uf
      if (normalizar(c[0]) === 'grupo') {
        cols = {
          grupo: 0,
          codigo: exigir(colunaDe(c, 'codigo da composicao'), 'Na aba de composições não achei a coluna "Código da Composição".'),
          descricao: exigir(colunaDe(c, 'descricao'), 'Na aba de composições não achei a coluna "Descrição".'),
          unidade: exigir(colunaDe(c, 'unidade'), 'Na aba de composições não achei a coluna "Unidade".'),
        }
      }
      continue
    }
    if (colunaUf === null) throw new ErroDeFormato(`Na aba de composições não achei a coluna de custos de ${UF}.`)
    // O código da composição vem numa fórmula de link: ...MATCH(104658,...). A célula só guarda um zero.
    const daFormula = /MATCH\(\s*(\d+)\s*,/.exec(linha.formulas[cols.codigo] ?? '')?.[1]
    const codigo = daFormula ?? (ehCodigo(c[cols.codigo]) && Number(c[cols.codigo]) > 0 ? c[cols.codigo].trim() : undefined)
    if (!codigo || !c[cols.descricao]) continue
    const custo = numero(c[colunaUf])
    composicoes.push({ codigo, descricao: c[cols.descricao], unidade: c[cols.unidade] ?? '', grupo: c[cols.grupo] ?? '', custo: custo !== null && custo > 0 ? custo : null })
  }
  if (!mes) throw new ErroDeFormato('Na aba de composições não achei o "Mês de Referência".')
  if (!cols) throw new ErroDeFormato('Na aba de composições não achei a linha de títulos (Grupo, Código da Composição...).')
  return { mes, composicoes }
}

function lerAnalitico(xml: string, textos: string[]): Map<string, ItemAnalitico[]> {
  let cols: { composicao: number; tipo: number; item: number; coeficiente: number } | null = null
  const porComposicao = new Map<string, ItemAnalitico[]>()
  for (const linha of linhasDaAba(xml, textos)) {
    const c = linha.celulas
    if (!cols) {
      if (normalizar(c[0]) === 'grupo' && colunaDe(c, 'tipo item') !== null) {
        cols = {
          composicao: exigir(colunaDe(c, 'codigo da composicao'), 'Na aba Analítico não achei a coluna "Código da Composição".'),
          tipo: exigir(colunaDe(c, 'tipo item'), 'Na aba Analítico não achei a coluna "Tipo Item".'),
          item: exigir(colunaDe(c, 'codigo do item'), 'Na aba Analítico não achei a coluna "Código do Item".'),
          coeficiente: exigir(colunaDe(c, 'coeficiente'), 'Na aba Analítico não achei a coluna "Coeficiente".'),
        }
      }
      continue
    }
    if (!ehCodigo(c[cols.composicao])) continue
    const dono = c[cols.composicao].trim()
    if (!porComposicao.has(dono)) porComposicao.set(dono, [])
    const tipo = normalizar(c[cols.tipo])
    if (!tipo) continue
    if ((tipo !== 'insumo' && tipo !== 'composicao') || !ehCodigo(c[cols.item])) continue
    porComposicao.get(dono)!.push({ tipo, codigo: c[cols.item].trim().replace(/^0+(?=\d)/, ''), coeficiente: numero(c[cols.coeficiente]) ?? 0 })
  }
  if (!cols) throw new ErroDeFormato('Na aba Analítico não achei a linha de títulos (Grupo, Código da Composição, Tipo Item...).')
  return porComposicao
}

type Divisao = { material: number; maoDeObra: number; equipamento: number; outros: number; semPreco: number }

function parteDaClasse(classe: string): 'material' | 'maoDeObra' | 'equipamento' | 'outros' {
  const nome = normalizar(classe)
  if (nome === 'material') return 'material'
  if (nome === 'mao de obra' || nome === 'encargos complementares') return 'maoDeObra'
  if (nome.startsWith('equipamento')) return 'equipamento'
  return 'outros'
}

/** Abre a planilha e devolve todos os insumos e composições de Goiás, com a divisão de custo das composições. */
export function interpretarReferencia(arquivo: Xlsx): Referencia {
  for (const nome of Object.values(ABAS)) {
    if (arquivo.abas[nome] === undefined) {
      throw new ErroDeFormato(`Não encontrei a aba "${nome}" no arquivo. Abas que existem: ${arquivo.nomesDasAbas.join(', ') || 'nenhuma'}.`)
    }
  }
  const { mes: mesInsumos, insumos } = lerInsumos(arquivo.abas[ABAS.insumos], arquivo.textos)
  const { mes: mesComposicoes, composicoes } = lerComposicoes(arquivo.abas[ABAS.composicoes], arquivo.textos)
  if (mesInsumos !== mesComposicoes) throw new ErroDeFormato(`As abas são de meses diferentes (${mesInsumos} e ${mesComposicoes}).`)
  const analitico = lerAnalitico(arquivo.abas[ABAS.analitico], arquivo.textos)

  const porCodigoInsumo = new Map(insumos.map((insumo) => [insumo.codigo, insumo]))
  const memoria = new Map<string, Divisao>()
  const emAndamento = new Set<string>()
  function dividir(codigo: string): Divisao {
    const pronta = memoria.get(codigo)
    if (pronta) return pronta
    const total: Divisao = { material: 0, maoDeObra: 0, equipamento: 0, outros: 0, semPreco: 0 }
    if (emAndamento.has(codigo)) return total
    emAndamento.add(codigo)
    for (const item of analitico.get(codigo) ?? []) {
      if (item.tipo === 'insumo') {
        const insumo = porCodigoInsumo.get(item.codigo)
        if (!insumo || insumo.preco === null) { total.semPreco += 1; continue }
        total[parteDaClasse(insumo.classe)] += item.coeficiente * insumo.preco
      } else {
        if (!analitico.has(item.codigo)) { total.semPreco += 1; continue }
        const parte = dividir(item.codigo)
        total.material += item.coeficiente * parte.material
        total.maoDeObra += item.coeficiente * parte.maoDeObra
        total.equipamento += item.coeficiente * parte.equipamento
        total.outros += item.coeficiente * parte.outros
        total.semPreco += parte.semPreco
      }
    }
    emAndamento.delete(codigo)
    memoria.set(codigo, total)
    return total
  }

  const itens: ItemSinapi[] = []
  for (const insumo of insumos) {
    const parte = parteDaClasse(insumo.classe)
    const valor = insumo.preco ?? 0
    itens.push({
      tipo: 'insumo', codigo: insumo.codigo, descricao: insumo.descricao, unidade: insumo.unidade, classe: insumo.classe, preco: insumo.preco,
      material: parte === 'material' ? valor : 0, maoDeObra: parte === 'maoDeObra' ? valor : 0,
      equipamento: parte === 'equipamento' ? valor : 0, outros: parte === 'outros' ? valor : 0, itensSemPreco: 0,
    })
  }
  const vistas = new Set<string>()
  for (const composicao of composicoes) {
    if (vistas.has(composicao.codigo)) continue
    vistas.add(composicao.codigo)
    const parte = dividir(composicao.codigo)
    itens.push({
      tipo: 'composicao', codigo: composicao.codigo, descricao: composicao.descricao, unidade: composicao.unidade, classe: composicao.grupo,
      preco: composicao.custo, material: parte.material, maoDeObra: parte.maoDeObra, equipamento: parte.equipamento, outros: parte.outros,
      itensSemPreco: parte.semPreco,
    })
  }
  if (!itens.some((item) => item.tipo === 'insumo' && item.preco !== null) || !itens.some((item) => item.tipo === 'composicao' && item.preco !== null)) {
    throw new ErroDeFormato(`Não encontrei nenhum preço de ${UF} no arquivo.`)
  }
  return { mes: mesInsumos, uf: UF, itens }
}

/** Lê o arquivo .xlsx inteiro (os bytes) e devolve a tabela de Goiás. */
export function lerArquivoSinapi(bytes: Uint8Array): Referencia {
  return interpretarReferencia(abrirXlsx(bytes, Object.values(ABAS)))
}
