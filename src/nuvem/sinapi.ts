import type { ItemAnterior } from '@/domain/sinapi/conferencia'
import { normalizar, type ItemSinapi, type Referencia } from '@/domain/sinapi/importacao'
import { supabase } from '@/nuvem/cliente'

/** Tabela SINAPI na nuvem: quais meses existem, o que há em cada um, importar um mês novo e consultar. */

export type MesSinapi = { mes: string; uf: string; situacao: 'importando' | 'pronta'; atual: boolean; insumos: number; composicoes: number; importadoEm: string }

export type ResultadoDeBusca = Pick<ItemSinapi, 'tipo' | 'codigo' | 'descricao' | 'unidade' | 'classe' | 'preco' | 'material' | 'maoDeObra' | 'equipamento' | 'outros' | 'itensSemPreco'>

const LOTE = 1000

function cliente() {
  if (!supabase) throw new Error('A tabela SINAPI fica na nuvem. Entre com a conta da empresa, com internet.')
  return supabase
}

function arredondar(valor: number): number {
  return Math.round(valor * 10000) / 10000
}

export async function listarMeses(): Promise<MesSinapi[]> {
  const { data, error } = await cliente().from('sinapi_referencia').select('mes, uf, situacao, atual, insumos, composicoes, importado_em').order('mes', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []).map((linha) => ({ mes: linha.mes, uf: linha.uf, situacao: linha.situacao, atual: linha.atual, insumos: linha.insumos, composicoes: linha.composicoes, importadoEm: linha.importado_em }))
}

/** O mês que a busca usa: o marcado como atual ou, na falta dele, o mais recente já pronto. */
export function mesEmUso(meses: MesSinapi[]): MesSinapi | null {
  return meses.find((item) => item.atual) ?? meses.find((item) => item.situacao === 'pronta') ?? null
}

export async function carregarItensDoMes(mes: string): Promise<ItemAnterior[]> {
  const itens: ItemAnterior[] = []
  for (let inicio = 0; ; inicio += LOTE) {
    const { data, error } = await cliente().from('sinapi_item').select('tipo, codigo, descricao, unidade, preco').eq('mes', mes).order('tipo').order('codigo').range(inicio, inicio + LOTE - 1)
    if (error) throw new Error(error.message)
    for (const linha of data ?? []) itens.push({ tipo: linha.tipo, codigo: linha.codigo, descricao: linha.descricao, unidade: linha.unidade, preco: linha.preco === null ? null : Number(linha.preco) })
    if ((data?.length ?? 0) < LOTE) return itens
  }
}

/**
 * Envia o mês para a nuvem em lotes. O mês só passa a valer no fim, depois de a nuvem conferir que chegou tudo.
 * Se falhar no meio, o que já subiu é apagado e o mês que estava valendo continua valendo.
 * Depois de publicado, os outros meses são apagados: o orçamento guarda o próprio preço e não precisa deles.
 * Devolve falso se a tabela nova entrou, mas alguma antiga não pôde ser apagada (a próxima importação tenta de novo).
 */
export async function importarReferencia(referencia: Referencia, substituir: boolean, aoAvancar: (enviados: number, total: number) => void): Promise<boolean> {
  const nuvem = cliente()
  if (substituir) {
    const { error } = await nuvem.from('sinapi_referencia').delete().eq('mes', referencia.mes)
    if (error) throw new Error(error.message)
  }
  const insumos = referencia.itens.filter((item) => item.tipo === 'insumo').length
  const composicoes = referencia.itens.length - insumos
  const criada = await nuvem.from('sinapi_referencia').insert({ mes: referencia.mes, uf: referencia.uf, situacao: 'importando', atual: false })
  if (criada.error) {
    throw new Error(criada.error.code === '23505' ? `O mês ${referencia.mes} já está carregado. Escolha substituir para importar de novo.` : criada.error.message)
  }
  try {
    for (let inicio = 0; inicio < referencia.itens.length; inicio += LOTE) {
      const lote = referencia.itens.slice(inicio, inicio + LOTE).map((item) => ({
        mes: referencia.mes,
        tipo: item.tipo,
        codigo: item.codigo,
        descricao: item.descricao,
        busca: normalizar(`${item.codigo} ${item.descricao}`),
        unidade: item.unidade,
        classe: item.classe,
        preco: item.preco === null ? null : arredondar(item.preco),
        material: arredondar(item.material),
        mao_de_obra: arredondar(item.maoDeObra),
        equipamento: arredondar(item.equipamento),
        outros: arredondar(item.outros),
        itens_sem_preco: item.itensSemPreco,
      }))
      const { error } = await nuvem.from('sinapi_item').insert(lote)
      if (error) throw new Error(error.message)
      aoAvancar(Math.min(inicio + LOTE, referencia.itens.length), referencia.itens.length)
    }
    const publicada = await nuvem.rpc('sinapi_publicar', { p_mes: referencia.mes, p_insumos: insumos, p_composicoes: composicoes })
    if (publicada.error) throw new Error(publicada.error.message)
  } catch (falha) {
    await nuvem.from('sinapi_referencia').delete().eq('mes', referencia.mes)
    throw falha
  }
  return apagarOutrosMeses(referencia.mes)
}

/** Um mês por vez: cada um tem milhares de itens, e todos juntos podem estourar o tempo do servidor. */
async function apagarOutrosMeses(mesQueFica: string): Promise<boolean> {
  try {
    const nuvem = cliente()
    const antigos = await nuvem.from('sinapi_referencia').select('mes').neq('mes', mesQueFica)
    if (antigos.error) return false
    let tudo = true
    for (const { mes } of antigos.data ?? []) {
      const { error } = await nuvem.from('sinapi_referencia').delete().eq('mes', mes)
      if (error) tudo = false
    }
    return tudo
  } catch {
    return false
  }
}

/** Busca por palavras, em qualquer ordem e sem diferença de acento. */
export type ClasseDeInsumo = 'material' | 'mao_de_obra' | 'equipamento'

/** Padrões da coluna "classe" do insumo. O "_" vale por uma letra, para casar "MÃO" com ou sem til. */
const PADRAO_DA_CLASSE: Record<ClasseDeInsumo, string> = { material: 'material', mao_de_obra: 'm_o de obra', equipamento: 'equipamento%' }

export async function buscarItens(mes: string, texto: string, tipo: 'todos' | 'insumo' | 'composicao', limite = 30, classe: ClasseDeInsumo | null = null): Promise<ResultadoDeBusca[]> {
  const palavras = normalizar(texto).split(' ').filter(Boolean)
  if (palavras.length === 0) return []
  let consulta = cliente().from('sinapi_item').select('tipo, codigo, descricao, unidade, classe, preco, material, mao_de_obra, equipamento, outros, itens_sem_preco').eq('mes', mes)
  if (tipo !== 'todos') consulta = consulta.eq('tipo', tipo)
  if (classe && tipo === 'insumo') consulta = consulta.ilike('classe', PADRAO_DA_CLASSE[classe])
  for (const palavra of palavras) consulta = consulta.ilike('busca', `%${palavra.replace(/[%_]/g, '')}%`)
  const { data, error } = await consulta.order('descricao').limit(limite)
  if (error) throw new Error(error.message)
  return (data ?? []).map((linha) => ({
    tipo: linha.tipo, codigo: linha.codigo, descricao: linha.descricao, unidade: linha.unidade, classe: linha.classe,
    preco: linha.preco === null ? null : Number(linha.preco), material: Number(linha.material), maoDeObra: Number(linha.mao_de_obra),
    equipamento: Number(linha.equipamento), outros: Number(linha.outros), itensSemPreco: linha.itens_sem_preco,
  }))
}
