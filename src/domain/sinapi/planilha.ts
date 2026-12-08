import { strFromU8, unzipSync } from 'fflate'

/**
 * Leitor mínimo de planilhas .xlsx, só o que a importação da SINAPI precisa: abas pelo nome e linhas com texto, número e fórmula.
 * Não depende de plataforma: recebe os bytes do arquivo e devolve texto.
 */

export type LinhaXlsx = {
  numero: number
  /** Valor de cada célula, pela posição da coluna (A = 0). Número vem como texto. */
  celulas: Record<number, string>
  /** Texto da fórmula, quando a célula tem uma. */
  formulas: Record<number, string>
}

export type Xlsx = {
  textos: string[]
  /** Nome da aba → conteúdo XML dela. Só as abas pedidas na abertura. */
  abas: Record<string, string>
  /** Todos os nomes de aba do arquivo, na ordem. */
  nomesDasAbas: string[]
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

export function decodificarEntidades(texto: string): string {
  if (!texto.includes('&')) return texto
  return texto.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-z]+);/g, (inteiro, nome: string) => {
    if (nome.startsWith('#x')) return String.fromCodePoint(parseInt(nome.slice(2), 16))
    if (nome.startsWith('#')) return String.fromCodePoint(parseInt(nome.slice(1), 10))
    return ENTIDADES[nome] ?? inteiro
  })
}

/** "AB" → 27 (A = 0). */
export function indiceDaColuna(letras: string): number {
  let n = 0
  for (const letra of letras) n = n * 26 + (letra.charCodeAt(0) - 64)
  return n - 1
}

function atributo(texto: string, nome: string): string | null {
  const achado = new RegExp(`(?:^|\\s)${nome}="([^"]*)"`).exec(texto)
  return achado ? decodificarEntidades(achado[1]) : null
}

function textoDe(xml: string, marca: string): string {
  let total = ''
  const padrao = new RegExp(`<${marca}(?:\\s[^>]*)?>([\\s\\S]*?)</${marca}>`, 'g')
  for (const parte of xml.matchAll(padrao)) total += parte[1]
  return decodificarEntidades(total)
}

function lerTextosCompartilhados(xml: string): string[] {
  const textos: string[] = []
  for (const item of xml.matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)) textos.push(textoDe(item[1], 't'))
  return textos
}

/**
 * Abre o arquivo e separa as abas pedidas. Se alguma aba pedida não existir, ela simplesmente não vem em `abas`.
 * Lança erro se o arquivo não for uma planilha .xlsx legível.
 */
export function abrirXlsx(bytes: Uint8Array, abasPedidas: string[]): Xlsx {
  let basicos: Record<string, Uint8Array>
  try {
    basicos = unzipSync(bytes, { filter: (arquivo) => ['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml'].includes(arquivo.name) })
  } catch {
    throw new Error('Não consegui abrir o arquivo. Ele precisa ser a planilha .xlsx baixada da Caixa.')
  }
  const livro = basicos['xl/workbook.xml']
  const relacoes = basicos['xl/_rels/workbook.xml.rels']
  if (!livro || !relacoes) throw new Error('O arquivo não parece ser uma planilha do Excel (.xlsx).')

  const alvos: Record<string, string> = {}
  for (const rel of strFromU8(relacoes).matchAll(/<Relationship\s([^>]*?)\/?>/g)) {
    const id = atributo(rel[1], 'Id')
    const alvo = atributo(rel[1], 'Target')
    if (id && alvo) alvos[id] = alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`
  }
  const caminhos: Record<string, string> = {}
  const nomesDasAbas: string[] = []
  for (const aba of strFromU8(livro).matchAll(/<sheet\s([^>]*?)\/?>/g)) {
    const nome = atributo(aba[1], 'name')
    const id = atributo(aba[1], 'r:id')
    if (!nome) continue
    nomesDasAbas.push(nome)
    if (id && alvos[id]) caminhos[nome] = alvos[id]
  }

  const quero = new Set(abasPedidas.map((nome) => caminhos[nome]).filter(Boolean))
  const conteudo = unzipSync(bytes, { filter: (arquivo) => quero.has(arquivo.name) })
  const abas: Record<string, string> = {}
  for (const nome of abasPedidas) {
    const caminho = caminhos[nome]
    if (caminho && conteudo[caminho]) abas[nome] = strFromU8(conteudo[caminho])
  }
  const textos = basicos['xl/sharedStrings.xml'] ? lerTextosCompartilhados(strFromU8(basicos['xl/sharedStrings.xml'])) : []
  return { textos, abas, nomesDasAbas }
}

/** Percorre as linhas de uma aba, uma de cada vez, sem montar a planilha inteira na memória. */
export function* linhasDaAba(xml: string, textos: string[]): Generator<LinhaXlsx> {
  for (const linha of xml.matchAll(/<row\s([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const numero = Number(atributo(linha[1], 'r') ?? 0)
    const celulas: Record<number, string> = {}
    const formulas: Record<number, string> = {}
    const corpo = linha[2] ?? ''
    for (const celula of corpo.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = atributo(celula[1], 'r')
      const coluna = ref ? /^[A-Z]+/.exec(ref)?.[0] : undefined
      if (!coluna) continue
      const indice = indiceDaColuna(coluna)
      const tipo = atributo(celula[1], 't')
      const dentro = celula[2] ?? ''
      const formula = /<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/.exec(dentro)
      if (formula) formulas[indice] = decodificarEntidades(formula[1])
      let valor: string | null = null
      if (tipo === 'inlineStr') valor = textoDe(dentro, 't')
      else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(dentro)
        if (v) valor = tipo === 's' ? (textos[Number(v[1])] ?? '') : decodificarEntidades(v[1])
      }
      if (valor !== null && valor !== '') celulas[indice] = valor
    }
    yield { numero, celulas, formulas }
  }
}
