import type { ItemSinapi, Referencia } from '@/domain/sinapi/importacao'

/** O que a tela de conferência mostra antes de confirmar a importação: o arquivo novo comparado com o mês que está valendo. */

export type ItemAnterior = Pick<ItemSinapi, 'tipo' | 'codigo' | 'descricao' | 'unidade' | 'preco'>

export type Contagem = { total: number; comPreco: number; semPreco: number }
export type Variacao = { tipo: 'insumo' | 'composicao'; codigo: string; descricao: string; unidade: string; antes: number; agora: number; percentual: number }
export type ItemCitado = { tipo: 'insumo' | 'composicao'; codigo: string; descricao: string }
export type Aviso = { gravidade: 'atencao' | 'informacao'; texto: string }

export type Conferencia = {
  mes: string
  mesAnterior: string | null
  insumos: Contagem
  composicoes: Contagem
  insumosAntes: Contagem | null
  composicoesAntes: Contagem | null
  sumiram: number
  novos: number
  sumiramAmostra: ItemCitado[]
  precosQueMudaramMuito: number
  maioresVariacoes: Variacao[]
  divergentes: number
  divergentesAmostra: { codigo: string; descricao: string; custoOficial: number; soma: number; percentual: number }[]
  avisos: Aviso[]
}

export const LIMITE_VARIACAO = 30
export const LIMITE_DIVERGENCIA = 3
/** Diferença mínima, em reais, para contar como divergência: abaixo disso é só arredondamento da tabela. */
export const DIFERENCA_MINIMA = 0.05
const AMOSTRA = 10

function contar(itens: { preco: number | null }[]): Contagem {
  const comPreco = itens.filter((item) => item.preco !== null).length
  return { total: itens.length, comPreco, semPreco: itens.length - comPreco }
}

function chave(item: { tipo: string; codigo: string }): string {
  return `${item.tipo}:${item.codigo}`
}

function percentual(valor: number): string {
  return `${Math.round(valor * 10) / 10}`.replace('.', ',')
}

export function conferirReferencia(nova: Referencia, anterior: { mes: string; itens: ItemAnterior[] } | null): Conferencia {
  const insumos = nova.itens.filter((item) => item.tipo === 'insumo')
  const composicoes = nova.itens.filter((item) => item.tipo === 'composicao')
  const insumosAntes = anterior ? contar(anterior.itens.filter((item) => item.tipo === 'insumo')) : null
  const composicoesAntes = anterior ? contar(anterior.itens.filter((item) => item.tipo === 'composicao')) : null

  const agora = new Map(nova.itens.map((item) => [chave(item), item]))
  const antes = new Map((anterior?.itens ?? []).map((item) => [chave(item), item]))
  const sumiramItens = [...antes.values()].filter((item) => !agora.has(chave(item)))
  const novos = [...agora.keys()].filter((codigo) => !antes.has(codigo)).length

  const variacoes: Variacao[] = []
  for (const [codigo, item] of agora) {
    const velho = antes.get(codigo)
    if (!velho || velho.preco === null || velho.preco <= 0 || item.preco === null) continue
    variacoes.push({ tipo: item.tipo, codigo: item.codigo, descricao: item.descricao, unidade: item.unidade, antes: velho.preco, agora: item.preco, percentual: ((item.preco - velho.preco) / velho.preco) * 100 })
  }
  variacoes.sort((a, b) => Math.abs(b.percentual) - Math.abs(a.percentual))
  const mudaramMuito = variacoes.filter((v) => Math.abs(v.percentual) > LIMITE_VARIACAO).length

  const divergentes = composicoes
    .filter((item) => item.preco !== null && item.preco > 0 && item.itensSemPreco === 0)
    .map((item) => {
      const soma = item.material + item.maoDeObra + item.equipamento + item.outros
      return { codigo: item.codigo, descricao: item.descricao, custoOficial: item.preco as number, soma, percentual: (Math.abs(soma - (item.preco as number)) / (item.preco as number)) * 100 }
    })
    .filter((item) => item.percentual > LIMITE_DIVERGENCIA && Math.abs(item.soma - item.custoOficial) >= DIFERENCA_MINIMA)
    .sort((a, b) => b.percentual - a.percentual)

  const avisos: Aviso[] = []
  if (anterior) {
    if (nova.mes === anterior.mes) avisos.push({ gravidade: 'informacao', texto: `O mês ${nova.mes} já está carregado. Importar de novo substitui os dados dele.` })
    else if (nova.mes < anterior.mes) avisos.push({ gravidade: 'atencao', texto: `Este arquivo é de ${nova.mes}, mais antigo que o mês que está valendo (${anterior.mes}).` })
    const queda = (agoraN: number, antesN: number) => antesN > 0 && (antesN - agoraN) / antesN > 0.1
    if (insumosAntes && queda(contar(insumos).comPreco, insumosAntes.comPreco)) avisos.push({ gravidade: 'atencao', texto: `Os insumos com preço caíram de ${insumosAntes.comPreco} para ${contar(insumos).comPreco}.` })
    if (composicoesAntes && queda(contar(composicoes).comPreco, composicoesAntes.comPreco)) avisos.push({ gravidade: 'atencao', texto: `As composições com preço caíram de ${composicoesAntes.comPreco} para ${contar(composicoes).comPreco}.` })
    if (sumiramItens.length > antes.size * 0.05) avisos.push({ gravidade: 'atencao', texto: `${sumiramItens.length} itens do mês anterior não aparecem neste arquivo.` })
    if (variacoes.length > 0 && mudaramMuito / variacoes.length > 0.05) avisos.push({ gravidade: 'atencao', texto: `${mudaramMuito} preços mudaram mais de ${LIMITE_VARIACAO}% em relação ao mês anterior (${percentual((mudaramMuito / variacoes.length) * 100)}% dos itens comparados).` })
  }
  const comparaveis = composicoes.filter((item) => item.preco !== null && item.itensSemPreco === 0).length
  if (comparaveis > 0 && divergentes.length / comparaveis > 0.02) avisos.push({ gravidade: 'atencao', texto: `${divergentes.length} composições têm a soma das partes mais de ${LIMITE_DIVERGENCIA}% diferente do custo oficial. A divisão entre material e mão de obra pode estar incorreta.` })

  return {
    mes: nova.mes,
    mesAnterior: anterior?.mes ?? null,
    insumos: contar(insumos),
    composicoes: contar(composicoes),
    insumosAntes,
    composicoesAntes,
    sumiram: sumiramItens.length,
    novos: anterior ? novos : 0,
    sumiramAmostra: sumiramItens.slice(0, AMOSTRA).map((item) => ({ tipo: item.tipo, codigo: item.codigo, descricao: item.descricao })),
    precosQueMudaramMuito: mudaramMuito,
    maioresVariacoes: variacoes.slice(0, AMOSTRA),
    divergentes: divergentes.length,
    divergentesAmostra: divergentes.slice(0, AMOSTRA),
    avisos,
  }
}
