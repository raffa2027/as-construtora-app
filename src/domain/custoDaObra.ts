import { resumoDeDespesas, type GrupoDoResumo } from '@/domain/resumoDespesas'
import { obraConcluida, type BaseDados } from '@/domain/tipos'

const centavos = (valor: number) => Math.round(valor * 100)
const reais = (cent: number) => cent / 100

export type CustoPorM2 = { area: number; sem: number; com: number }

export type CustoDaObra = {
  concluida: boolean
  /** Grupos de despesa da construção, sem o terreno, as vendas e o pós-obra. */
  grupos: GrupoDoResumo[]
  grupoTerreno: GrupoDoResumo | null
  semTerreno: number
  terreno: number
  comTerreno: number
  posObra: number
  totalComPosObra: number
  /** Do custo com o terreno, o que já foi pago e o que falta. */
  pago: number
  aPagar: number
  /** Construído usa a área total da obra, com as áreas comuns. Nulo sem a área no cadastro. */
  m2Construido: CustoPorM2 | null
  /** Nulo sem unidades ou quando alguma está sem área privativa. */
  m2Privativo: CustoPorM2 | null
}

export const ehGrupoTerreno = (nome: string) => nome.trim().toLowerCase() === 'terreno'

/** A base só com as despesas da construção e do terreno: saem os custos de venda (os lançados na unidade e o grupo Vendas) e os gastos de pós-obra. */
export function baseDoCusto(base: BaseDados): BaseDados {
  const categoriasDe = (ehDoGrupo: (nome: string) => boolean) => {
    const grupos = new Set(base.gruposDespesa.filter((item) => ehDoGrupo(item.nome)).map((item) => item.id))
    return new Set(base.categoriasDespesa.filter((item) => grupos.has(item.grupoId)).map((item) => item.id))
  }
  const doTerreno = categoriasDe(ehGrupoTerreno)
  const deVendas = categoriasDe((nome) => nome.trim().toLowerCase() === 'vendas')
  return { ...base, despesas: base.despesas.filter((item) => doTerreno.has(item.categoriaId) || (!item.unidadeId && !item.posObra && !deVendas.has(item.categoriaId))) }
}

/** Quanto a obra custou (ou já custou). Segue as mesmas regras do resultado da obra, sem nada de venda. */
export function custoDaObra(base: BaseDados, obraId: string): CustoDaObra | null {
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return null
  const filtrada = baseDoCusto(base)
  const todos = resumoDeDespesas(filtrada, obraId, '').grupos
  const grupos = todos.filter((item) => !ehGrupoTerreno(item.nome))
  const grupoTerreno = todos.find((item) => ehGrupoTerreno(item.nome)) ?? null
  const somar = (lista: GrupoDoResumo[], campo: 'pago' | 'aPagar') => lista.reduce((total, item) => total + centavos(item[campo]), 0)
  const semTerreno = somar(grupos, 'pago') + somar(grupos, 'aPagar')
  const terreno = grupoTerreno ? centavos(grupoTerreno.pago) + centavos(grupoTerreno.aPagar) : 0
  // O que o filtro tirou e é pós-obra: somado à parte, como no resultado.
  const mantidas = new Set(filtrada.despesas.map((item) => item.id))
  const posObra = base.despesas.filter((item) => item.obraId === obraId && item.posObra && !item.unidadeId && !mantidas.has(item.id)).reduce((total, item) => total + centavos(item.valor), 0)
  const porArea = (area: number): CustoPorM2 => ({ area, sem: reais(Math.round(semTerreno / area)), com: reais(Math.round((semTerreno + terreno) / area)) })
  const unidades = base.unidades.filter((item) => item.obraId === obraId)
  const privativa = unidades.every((item) => typeof item.area === 'number' && item.area > 0) ? unidades.reduce((total, item) => total + item.area!, 0) : 0
  return {
    concluida: obraConcluida(obra), grupos, grupoTerreno,
    semTerreno: reais(semTerreno), terreno: reais(terreno), comTerreno: reais(semTerreno + terreno),
    posObra: reais(posObra), totalComPosObra: reais(semTerreno + terreno + posObra),
    pago: reais(somar(todos, 'pago')), aPagar: reais(somar(todos, 'aPagar')),
    m2Construido: obra.areaTotal && obra.areaTotal > 0 ? porArea(obra.areaTotal) : null,
    m2Privativo: privativa > 0 ? porArea(privativa) : null,
  }
}
