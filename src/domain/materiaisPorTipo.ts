import { formatarNumero } from '@/domain/datas'
import { linhasAvulsas } from '@/domain/materialAvulso'
import { gruposDePedidos, itensComDesconto, nomeDaPessoa } from '@/domain/pedidos'
import { transferenciasDaObra } from '@/domain/resumoDespesas'
import type { BaseDados } from '@/domain/tipos'

/**
 * Quanto de cada tipo de material chegou na obra e quanto custou. Conta o que foi recebido (no preço do pedido, com o desconto),
 * a sobra transferida de outra obra e, só com o valor, o material avulso lançado como despesa.
 */

export type CompraDoMaterial = { chave: string; descricao: string; data: string; quantidade: number; unidade: string; valor: number }
export type MaterialNoRelatorio = { chave: string; nome: string; unidade: string; quantidade: number; valor: number; compras: CompraDoMaterial[] }
export type Quantidade = { unidade: string; quantidade: number; valor: number }
export type TipoNoRelatorio = { chave: string; nome: string; valor: number; quantidades: Quantidade[]; materiais: MaterialNoRelatorio[] }
export type MateriaisPorTipo = { tipos: TipoNoRelatorio[]; avulso: { valor: number; itens: { chave: string; descricao: string; data: string; valor: number }[] }; total: number }

const arredondar = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100
export const SEM_TIPO = 'Sem tipo'

type Chegada = CompraDoMaterial & { materialId: string; nome: string }

function chegadas(base: BaseDados, obraId: string): Chegada[] {
  const pedidos = gruposDePedidos(base, obraId)
  const lista: Chegada[] = []
  for (const entrega of base.recebimentos.filter((item) => item.obraId === obraId && item.tipo === 'entrega')) {
    const vigente = pedidos.find((grupo) => grupo.numero === entrega.numeroPedido)?.vigente ?? null
    const rateio = vigente ? itensComDesconto(vigente) : []
    const fornecedor = base.pessoas.find((pessoa) => pessoa.id === vigente?.fornecedorId)
    entrega.itens.forEach((linha, indice) => {
      const doPedido = rateio.find((item) => item.item.id === linha.itemId)
      const materialId = linha.materialId ?? doPedido?.item.materialId ?? ''
      if (!(linha.quantidade > 0)) return
      lista.push({
        chave: `${entrega.id}-${indice}`, materialId, nome: linha.nome ?? doPedido?.item.nome ?? 'Material', unidade: linha.unidade ?? doPedido?.item.unidade ?? '',
        descricao: `Pedido ${entrega.numeroPedido}${fornecedor ? ` · ${nomeDaPessoa(fornecedor)}` : ''}`, data: entrega.data,
        quantidade: linha.quantidade, valor: linha.quantidade * (linha.precoLiquido ?? doPedido?.precoLiquido ?? 0),
      })
    })
  }
  for (const entrada of transferenciasDaObra(base, obraId, '')) {
    lista.push({ chave: entrada.id, materialId: entrada.materialId, nome: entrada.nome, unidade: entrada.unidade, descricao: `Transferência de ${entrada.origem}`, data: entrada.data, quantidade: entrada.quantidade, valor: entrada.quantidade * (entrada.valorUnitario ?? 0) })
  }
  for (const linha of linhasAvulsas(base, obraId)) {
    lista.push({ chave: linha.id, materialId: linha.materialId, nome: linha.nome, unidade: linha.unidade, descricao: linha.fornecedor ? `Compra avulsa · ${linha.fornecedor}` : 'Compra avulsa', data: linha.data, quantidade: linha.quantidade, valor: linha.valor })
  }
  return lista.sort((a, b) => a.data.localeCompare(b.data))
}

export function materiaisPorTipo(base: BaseDados, obraId: string): MateriaisPorTipo {
  const tipos = new Map<string, { nome: string; materiais: Map<string, MaterialNoRelatorio> }>()
  for (const chegada of chegadas(base, obraId)) {
    const material = base.materiais.find((item) => item.id === chegada.materialId)
    const tipo = base.tiposMaterial.find((item) => item.id === material?.tipoId)
    const chaveDoTipo = tipo?.id ?? 'sem-tipo'
    if (!tipos.has(chaveDoTipo)) tipos.set(chaveDoTipo, { nome: tipo?.nome ?? SEM_TIPO, materiais: new Map() })
    const materiais = tipos.get(chaveDoTipo)!.materiais
    const chave = `${chegada.materialId || chegada.nome}|${chegada.unidade}`
    const atual = materiais.get(chave) ?? { chave, nome: material?.nome ?? chegada.nome, unidade: chegada.unidade, quantidade: 0, valor: 0, compras: [] }
    atual.quantidade += chegada.quantidade
    atual.valor += chegada.valor
    atual.compras.push({ chave: chegada.chave, descricao: chegada.descricao, data: chegada.data, quantidade: chegada.quantidade, unidade: chegada.unidade, valor: arredondar(chegada.valor) })
    materiais.set(chave, atual)
  }
  const lista = [...tipos].map(([chave, { nome, materiais }]): TipoNoRelatorio => {
    const dos = [...materiais.values()].map((item) => ({ ...item, quantidade: arredondar(item.quantidade), valor: arredondar(item.valor) })).sort((a, b) => b.valor - a.valor)
    // Unidades diferentes não se somam.
    const quantidades: Quantidade[] = []
    for (const item of dos) {
      const igual = quantidades.find((q) => q.unidade === item.unidade)
      if (igual) {
        igual.quantidade = arredondar(igual.quantidade + item.quantidade)
        igual.valor = arredondar(igual.valor + item.valor)
      } else quantidades.push({ unidade: item.unidade, quantidade: item.quantidade, valor: item.valor })
    }
    return { chave, nome, materiais: dos, quantidades, valor: arredondar(dos.reduce((soma, item) => soma + item.valor, 0)) }
  }).sort((a, b) => Number(a.chave === 'sem-tipo') - Number(b.chave === 'sem-tipo') || b.valor - a.valor)

  // Material comprado direto, lançado como despesa: não tem quantidade.
  const grupos = new Set(base.gruposDespesa.filter((item) => item.id === 'gd-materiais' || item.nome.trim().toLowerCase() === 'compra de materiais').map((item) => item.id))
  const categorias = new Set(base.categoriasDespesa.filter((item) => grupos.has(item.grupoId)).map((item) => item.id))
  const itens = base.despesas.filter((item) => item.obraId === obraId && !item.unidadeId && !item.materiais && categorias.has(item.categoriaId))
    .sort((a, b) => a.data.localeCompare(b.data)).map((item) => ({ chave: item.id, descricao: item.descricao, data: item.data, valor: item.valor }))
  const avulso = { valor: arredondar(itens.reduce((soma, item) => soma + item.valor, 0)), itens }
  return { tipos: lista, avulso, total: arredondar(lista.reduce((soma, item) => soma + item.valor, 0) + avulso.valor) }
}

export const textoDaQuantidade = (quantidade: number, unidade: string) => `${formatarNumero(quantidade).replace(/,00$/, '')} ${unidade.toLowerCase()}`.trim()
export const precoMedio = (valor: number, quantidade: number) => (quantidade > 0 ? arredondar(valor / quantidade) : 0)
