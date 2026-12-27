import { linhasAvulsas } from '@/domain/materialAvulso'
import type { Resultado } from '@/domain/operacoes'
import { itensComDesconto, podeAprovarPedido, podeEditarPedido, podeVerPedido } from '@/domain/pedidos'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { BaseDados, DestinoPedido, EntradaDeEstoque, PedidoCompra, RecebimentoCompra, Relogio, SaidaEstoque } from '@/domain/tipos'

/**
 * Estoque por obra. O que entra é o que foi recebido com destino "Estoque da obra"; o que sai é o que o engenheiro usa numa etapa.
 * O saldo de cada material tem preço médio (valor total ÷ quantidade), e a saída é valorada pelo preço médio do momento.
 * O que foi recebido com destino a uma etapa não passa pelo estoque: é gasto direto dela.
 */

export const SEM_PERMISSAO_ESTOQUE = 'Seu perfil não pode movimentar o estoque desta obra.'
export const SO_QUEM_APROVA_DESFAZ_SAIDA = 'Só o administrador exclui uma saída já registrada.'

/** Vê o estoque quem vê os pedidos ou tem a permissão de estoque (o encarregado só consulta). */
export function podeVerEstoque(base: BaseDados, usuarioId: string, obraId: string): boolean {
  if (podeVerPedido(base, usuarioId, obraId)) return true
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  const perfil = usuario ? base.perfis.find((item) => item.id === usuario.perfilId) : undefined
  if (!usuario || !perfil || !pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'estoque', 'ver')) return false
  return obrasVisiveis(base, usuario, perfil).some((obra) => obra.id === obraId)
}
export const podeMovimentarEstoque = podeEditarPedido

function arredondar(valor: number, casas = 2): number {
  const fator = 10 ** casas
  return Math.round((valor + Number.EPSILON) * fator) / fator
}

export type LinhaDeCompra = {
  recebimentoId: string
  data: string
  criadoEm: string
  numeroPedido: number
  itemId: string
  materialId: string
  nome: string
  unidade: string
  quantidade: number
  precoLiquido: number
  destino: DestinoPedido | null
}

/** Cada linha entregue, com o que o item era no recebimento. Registros antigos buscam o dado no pedido. */
export function linhasDeCompra(base: Pick<BaseDados, 'recebimentos' | 'pedidos'>, obraId: string): LinhaDeCompra[] {
  const doItem = (registro: RecebimentoCompra, itemId: string) => {
    const revisoes = base.pedidos.filter((p) => p.obraId === obraId && p.numero === registro.numeroPedido && p.itens.some((i) => i.id === itemId))
    const pedido: PedidoCompra | undefined = revisoes.find((p) => p.situacao === 'aprovado') ?? revisoes[revisoes.length - 1]
    if (!pedido) return null
    const indice = pedido.itens.findIndex((i) => i.id === itemId)
    return { item: pedido.itens[indice]!, precoLiquido: itensComDesconto(pedido)[indice]?.precoLiquido ?? pedido.itens[indice]!.precoUnitario }
  }
  const linhas: LinhaDeCompra[] = []
  for (const registro of base.recebimentos) {
    if (registro.obraId !== obraId || registro.tipo !== 'entrega') continue
    for (const linha of registro.itens) {
      const antigo = linha.materialId && linha.precoLiquido !== undefined ? null : doItem(registro, linha.itemId)
      const materialId = linha.materialId ?? antigo?.item.materialId
      if (!materialId) continue
      linhas.push({
        recebimentoId: registro.id, data: registro.data, criadoEm: registro.criadoEm, numeroPedido: registro.numeroPedido, itemId: linha.itemId,
        materialId, nome: linha.nome ?? antigo?.item.nome ?? 'Material', unidade: linha.unidade ?? antigo?.item.unidade ?? 'UN',
        quantidade: linha.quantidade, precoLiquido: linha.precoLiquido ?? antigo?.precoLiquido ?? 0,
        destino: linha.destino !== undefined ? linha.destino : antigo?.item.destino ?? null,
      })
    }
  }
  return linhas
}

export type Movimento = {
  tipo: 'entrada' | 'saida'
  id: string
  data: string
  criadoEm: string
  materialId: string
  nome: string
  unidade: string
  quantidade: number
  /** Valor da entrada, ou custo da saída pelo preço médio do momento. */
  valor: number
  numeroPedido?: number
  /** Estoque inicial: de onde veio (texto livre). */
  origem?: string
  etapaId?: string
  observacao?: string
}

export type SaldoDeMaterial = { materialId: string; nome: string; unidade: string; quantidade: number; valor: number; precoMedio: number }

export type Estoque = { saldos: SaldoDeMaterial[]; movimentos: Movimento[]; negativo: string | null }

/** Calcula saldos e movimentos na ordem em que aconteceram. `negativo` traz o nome de um material que ficou com saldo menor que zero, se houver. */
export function estoqueDaObra(base: Pick<BaseDados, 'recebimentos' | 'pedidos' | 'saidasEstoque'> & { entradasEstoque?: EntradaDeEstoque[]; despesas?: BaseDados['despesas'] }, obraId: string): Estoque {
  const eventos: (Movimento & { ordem: number })[] = []
  for (const entrada of base.entradasEstoque ?? []) {
    if (entrada.obraId !== obraId || entrada.situacao !== 'aprovada') continue
    eventos.push({
      tipo: 'entrada', id: entrada.id, data: entrada.data, criadoEm: entrada.criadoEm, materialId: entrada.materialId, nome: entrada.nome, unidade: entrada.unidade,
      quantidade: entrada.quantidade, valor: arredondar(entrada.quantidade * (entrada.valorUnitario ?? 0)), origem: entrada.origem, ordem: 0,
    })
  }
  for (const linha of linhasDeCompra(base, obraId)) {
    if (linha.destino?.tipo !== 'estoque') continue
    eventos.push({
      tipo: 'entrada', id: linha.recebimentoId + ':' + linha.itemId, data: linha.data, criadoEm: linha.criadoEm, materialId: linha.materialId, nome: linha.nome,
      unidade: linha.unidade, quantidade: linha.quantidade, valor: arredondar(linha.quantidade * linha.precoLiquido), numeroPedido: linha.numeroPedido, ordem: 0,
    })
  }
  // Material avulso (despesa) que foi para o estoque.
  for (const linha of linhasAvulsas(base, obraId)) {
    if (linha.destino.tipo !== 'estoque') continue
    eventos.push({ tipo: 'entrada', id: linha.id, data: linha.data, criadoEm: linha.criadoEm, materialId: linha.materialId, nome: linha.nome, unidade: linha.unidade, quantidade: linha.quantidade, valor: linha.valor, origem: linha.fornecedor ? `Compra avulsa · ${linha.fornecedor}` : 'Compra avulsa', ordem: 0 })
  }
  for (const saida of base.saidasEstoque) {
    if (saida.obraId !== obraId) continue
    eventos.push({
      tipo: 'saida', id: saida.id, data: saida.data, criadoEm: saida.criadoEm, materialId: saida.materialId, nome: saida.nome, unidade: saida.unidade,
      quantidade: saida.quantidade, valor: 0, etapaId: saida.etapaId, observacao: saida.observacao, ordem: 1,
    })
  }
  // No mesmo dia a entrada vem antes da saída; depois, a ordem do registro.
  eventos.sort((a, b) => a.data.localeCompare(b.data) || a.ordem - b.ordem || a.criadoEm.localeCompare(b.criadoEm))
  const saldos = new Map<string, SaldoDeMaterial>()
  let negativo: string | null = null
  for (const evento of eventos) {
    const saldo = saldos.get(evento.materialId) ?? { materialId: evento.materialId, nome: evento.nome, unidade: evento.unidade, quantidade: 0, valor: 0, precoMedio: 0 }
    saldo.nome = evento.nome
    if (evento.tipo === 'entrada') {
      saldo.quantidade = arredondar(saldo.quantidade + evento.quantidade, 4)
      saldo.valor = arredondar(saldo.valor + evento.valor)
    } else {
      const medio = saldo.quantidade > 0 ? saldo.valor / saldo.quantidade : 0
      evento.valor = arredondar(evento.quantidade * medio)
      saldo.quantidade = arredondar(saldo.quantidade - evento.quantidade, 4)
      saldo.valor = arredondar(saldo.valor - evento.valor)
      if (saldo.quantidade < -0.00001 && !negativo) negativo = saldo.nome
      if (Math.abs(saldo.quantidade) <= 0.00001) saldo.valor = 0
    }
    saldo.precoMedio = saldo.quantidade > 0 ? arredondar(saldo.valor / saldo.quantidade) : 0
    saldos.set(evento.materialId, saldo)
  }
  return {
    saldos: [...saldos.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    movimentos: eventos.map(({ ordem: _ordem, ...resto }) => resto).reverse(),
    negativo,
  }
}

/** Gasto realizado de uma etapa: compras recebidas direto nela + saídas do estoque, pelo preço médio. */
export function gastoDaEtapa(base: Pick<BaseDados, 'recebimentos' | 'pedidos' | 'saidasEstoque'> & { despesas?: BaseDados['despesas'] }, obraId: string, etapaId: string): { direto: number; doEstoque: number; total: number } {
  const comprado = linhasDeCompra(base, obraId)
    .filter((linha) => linha.destino?.tipo === 'etapa' && linha.destino.etapaId === etapaId)
    .reduce((soma, linha) => soma + linha.quantidade * linha.precoLiquido, 0)
  const avulso = linhasAvulsas(base, obraId)
    .filter((linha) => linha.destino.tipo === 'etapa' && linha.destino.etapaId === etapaId)
    .reduce((soma, linha) => soma + linha.valor, 0)
  const direto = arredondar(comprado + avulso)
  const doEstoque = arredondar(estoqueDaObra(base, obraId).movimentos.filter((m) => m.tipo === 'saida' && m.etapaId === etapaId).reduce((soma, m) => soma + m.valor, 0))
  return { direto, doEstoque, total: arredondar(direto + doEstoque) }
}

export type EntradaSaida = { materialId: string; etapaId: string | null; quantidade: number; data: string; observacao: string }

export function registrarSaida(base: BaseDados, autorId: string, obraId: string, entrada: EntradaSaida, relogio: Relogio): Resultado {
  if (!podeMovimentarEstoque(base, autorId, obraId)) return { ok: false, erro: SEM_PERMISSAO_ESTOQUE }
  const autor = base.usuarios.find((item) => item.id === autorId)!
  const saldo = estoqueDaObra(base, obraId).saldos.find((item) => item.materialId === entrada.materialId)
  if (!saldo || saldo.quantidade <= 0) return { ok: false, erro: 'Este material não tem saldo no estoque da obra.' }
  if (!entrada.etapaId || !base.etapas.some((item) => item.id === entrada.etapaId && item.obraId === obraId)) return { ok: false, erro: 'Escolha a etapa que vai usar o material.', erros: { etapa: 'Escolha a etapa.' } }
  if (!(entrada.quantidade > 0)) return { ok: false, erro: 'Informe a quantidade que saiu do estoque.', erros: { quantidade: 'Informe a quantidade.' } }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entrada.data) || Number.isNaN(Date.parse(entrada.data))) return { ok: false, erro: 'Informe a data da saída.', erros: { data: 'Informe a data.' } }
  if (entrada.quantidade > saldo.quantidade + 0.00001) {
    return { ok: false, erro: `Só há ${saldo.quantidade.toLocaleString('pt-BR')} ${saldo.unidade.toLowerCase()} de ${saldo.nome} no estoque.`, erros: { quantidade: 'Maior que o saldo.' } }
  }
  const saida: SaidaEstoque = {
    id: relogio.novoId(), obraId, materialId: entrada.materialId, nome: saldo.nome, unidade: saldo.unidade, quantidade: arredondar(entrada.quantidade, 4),
    etapaId: entrada.etapaId, data: entrada.data, observacao: entrada.observacao.trim(), criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome,
  }
  const nova = { ...base, saidasEstoque: [...base.saidasEstoque, saida] }
  // Uma saída com data anterior pode deixar o saldo negativo em algum ponto do histórico.
  const negativo = estoqueDaObra(nova, obraId).negativo
  if (negativo) return { ok: false, erro: `Com essa data, ${negativo} ficaria com saldo negativo no histórico. Use uma data em que o material já estava no estoque.` }
  return { ok: true, id: saida.id, base: nova }
}

/** Exclui uma saída registrada por engano; o material volta ao saldo. Só o administrador. */
export function excluirSaida(base: BaseDados, autorId: string, saidaId: string): Resultado {
  const saida = base.saidasEstoque.find((item) => item.id === saidaId)
  if (!saida) return { ok: false, erro: 'Saída não encontrada.' }
  if (!base.usuarios.some((u) => u.id === autorId) || !podeAprovarPedido(base, autorId, saida.obraId)) return { ok: false, erro: SO_QUEM_APROVA_DESFAZ_SAIDA }
  return { ok: true, base: { ...base, saidasEstoque: base.saidasEstoque.filter((item) => item.id !== saidaId) } }
}

/** Antes de excluir um recebimento: a entrada dele pode já ter sido usada em saídas. Devolve o nome do material que ficaria negativo. */
export function materialQueFicariaNegativo(base: BaseDados, obraId: string, recebimentoId: string): string | null {
  const sem = { ...base, recebimentos: base.recebimentos.filter((item) => item.id !== recebimentoId) }
  return estoqueDaObra(sem, obraId).negativo
}
