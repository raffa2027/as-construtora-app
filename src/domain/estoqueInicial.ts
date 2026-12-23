import { estoqueDaObra, podeVerEstoque } from '@/domain/estoque'
import type { Resultado } from '@/domain/operacoes'
import { podeAprovarPedido, podeEditarPedido } from '@/domain/pedidos'
import { dataValida } from '@/domain/recebimentos'
import type { BaseDados, EntradaDeEstoque, Relogio } from '@/domain/tipos'

export const SO_QUEM_APROVA_ESTOQUE = 'Só quem aprova pedidos da obra decide a transferência de estoque.'

const arredondar = (valor: number, casas = 2) => Math.round((valor + Number.EPSILON) * 10 ** casas) / 10 ** casas

/** Quem pede: o engenheiro da obra (o administrador lança direto, sem pedir). */
export function podePedirEstoqueInicial(base: BaseDados, usuarioId: string, obraId: string): boolean {
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  const perfil = usuario && base.perfis.find((item) => item.id === usuario.perfilId)
  if (!usuario || !perfil) return false
  if (podeAprovarPedido(base, usuarioId, obraId)) return true
  return perfil.codigo === 'engenheiro' && podeEditarPedido(base, usuarioId, obraId) && podeVerEstoque(base, usuarioId, obraId)
}

export type EntradaEstoqueInicial = { materialId: string; quantidade: number; valorUnitario: number | null; data: string; origem: string; obraOrigemId?: string }

/** Último preço pago por um material em pedido aprovado de qualquer obra: serve de sugestão para o valor médio. */
export function ultimoPrecoDoMaterial(base: Pick<BaseDados, 'pedidos'>, materialId: string): number | null {
  const achados = base.pedidos
    .filter((pedido) => pedido.situacao === 'aprovado')
    .flatMap((pedido) => pedido.itens.filter((item) => item.materialId === materialId && item.precoUnitario > 0).map((item) => ({ quando: pedido.decididoEm ?? pedido.criadoEm, preco: item.precoUnitario })))
    .sort((a, b) => b.quando.localeCompare(a.quando))
  return achados[0]?.preco ?? null
}

const direto = (base: BaseDados, usuarioId: string, obraId: string) => podeAprovarPedido(base, usuarioId, obraId)

type DadosConferidos = Pick<EntradaDeEstoque, 'materialId' | 'nome' | 'unidade' | 'quantidade' | 'valorUnitario' | 'data' | 'origem' | 'obraOrigemId'>

/** Valida o que foi digitado, no pedido novo e no reenvio. */
function conferir(base: BaseDados, obraId: string, entrada: EntradaEstoqueInicial, exigeValor: boolean): DadosConferidos | Extract<Resultado, { ok: false }> {
  if (!base.obras.some((item) => item.id === obraId)) return { ok: false, erro: 'Obra não encontrada.' }
  const material = base.materiais.find((item) => item.id === entrada.materialId)
  const erros: Record<string, string> = {}
  const deOnde = entrada.obraOrigemId ? base.obras.find((item) => item.id === entrada.obraOrigemId && item.id !== obraId) : undefined
  const origem = entrada.obraOrigemId ? (deOnde?.nome ?? '') : entrada.origem.trim()
  if (!origem) erros.origem = 'Informe de qual obra veio.'
  if (!material) erros.materialId = 'Escolha o material.'
  if (!Number.isFinite(entrada.quantidade) || !(entrada.quantidade > 0)) erros.quantidade = 'Informe a quantidade.'
  if (entrada.valorUnitario !== null && !(Number.isFinite(entrada.valorUnitario) && entrada.valorUnitario > 0)) erros.valorUnitario = 'O valor precisa ser maior que zero.'
  if (exigeValor && entrada.valorUnitario === null) erros.valorUnitario = 'Informe o valor médio.'
  if (!dataValida(entrada.data)) erros.data = 'Informe a data.'
  const primeiro = Object.values(erros)[0]
  if (primeiro) return { ok: false, erro: primeiro, erros }
  return {
    materialId: material!.id, nome: material!.nome, unidade: material!.unidade, quantidade: arredondar(entrada.quantidade, 4),
    valorUnitario: entrada.valorUnitario === null ? null : arredondar(entrada.valorUnitario), data: entrada.data, origem, obraOrigemId: deOnde?.id,
  }
}

export function lancarEstoqueInicial(base: BaseDados, autorId: string, obraId: string, entrada: EntradaEstoqueInicial, relogio: Relogio): Resultado {
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!autor || !podePedirEstoqueInicial(base, autorId, obraId)) return { ok: false, erro: 'Seu perfil não pode incluir transferência de estoque nesta obra.' }
  const conferida = conferir(base, obraId, entrada, direto(base, autorId, obraId))
  if ('ok' in conferida) return conferida
  const agora = relogio.agora()
  const vale = direto(base, autorId, obraId)
  const nova: EntradaDeEstoque = {
    id: relogio.novoId(), obraId, ...conferida,
    situacao: vale ? 'aprovada' : 'pendente', pedidoPorId: autor.id, pedidoPorNome: autor.nome, criadoEm: agora,
    ...(vale ? { decididoPorId: autor.id, decididoPorNome: autor.nome, decididoEm: agora } : {}),
  }
  return { ok: true, id: nova.id, base: { ...base, entradasEstoque: [...base.entradasEstoque, nova] } }
}

function pendente(base: BaseDados, autorId: string, id: string): EntradaDeEstoque | string {
  const entrada = base.entradasEstoque.find((item) => item.id === id)
  if (!entrada) return 'Pedido de estoque não encontrado.'
  if (!base.usuarios.some((item) => item.id === autorId) || !podeAprovarPedido(base, autorId, entrada.obraId)) return SO_QUEM_APROVA_ESTOQUE
  if (entrada.situacao !== 'pendente') return 'Este pedido já foi decidido.'
  return entrada
}

const trocar = (base: BaseDados, nova: EntradaDeEstoque): BaseDados => ({ ...base, entradasEstoque: base.entradasEstoque.map((item) => (item.id === nova.id ? nova : item)) })

/** Aprova. Se o pedido veio sem valor, o administrador informa aqui. */
export function aprovarEstoqueInicial(base: BaseDados, autorId: string, id: string, valorUnitario: number | null, relogio: Relogio): Resultado {
  const entrada = pendente(base, autorId, id)
  if (typeof entrada === 'string') return { ok: false, erro: entrada }
  const valor = valorUnitario ?? entrada.valorUnitario
  if (valor === null || !Number.isFinite(valor) || !(valor > 0)) return { ok: false, erro: 'Informe o valor médio para aprovar.', erros: { valorUnitario: 'Informe o valor médio.' } }
  const autor = base.usuarios.find((item) => item.id === autorId)!
  return { ok: true, id, base: trocar(base, { ...entrada, valorUnitario: arredondar(valor), situacao: 'aprovada', decididoPorId: autor.id, decididoPorNome: autor.nome, decididoEm: relogio.agora() }) }
}

export function devolverEstoqueInicial(base: BaseDados, autorId: string, id: string, motivo: string, relogio: Relogio): Resultado {
  const entrada = pendente(base, autorId, id)
  if (typeof entrada === 'string') return { ok: false, erro: entrada }
  if (motivo.trim().length < 3) return { ok: false, erro: 'Diga o motivo da devolução.', erros: { motivo: 'Informe o motivo.' } }
  const autor = base.usuarios.find((item) => item.id === autorId)!
  const agora = relogio.agora()
  const historico = [...(entrada.historico ?? []), { tipo: 'devolvida' as const, em: agora, porNome: autor.nome, texto: motivo.trim() }]
  return { ok: true, id, base: trocar(base, { ...entrada, situacao: 'devolvida', motivo: motivo.trim(), historico, decididoPorId: autor.id, decididoPorNome: autor.nome, decididoEm: agora }) }
}

/** Só quem pediu responde ou cancela o próprio pedido. */
function meuPedido(base: BaseDados, autorId: string, id: string): EntradaDeEstoque | string {
  const entrada = base.entradasEstoque.find((item) => item.id === id)
  if (!entrada) return 'Pedido de transferência não encontrado.'
  if (entrada.pedidoPorId !== autorId || !podePedirEstoqueInicial(base, autorId, entrada.obraId)) return 'Só quem fez o pedido pode alterá-lo.'
  return entrada
}

/** Pedido devolvido: quem pediu responde, corrige o que precisar e manda de novo para aprovação. */
export function reenviarTransferencia(base: BaseDados, autorId: string, id: string, dados: EntradaEstoqueInicial, resposta: string, relogio: Relogio): Resultado {
  const entrada = meuPedido(base, autorId, id)
  if (typeof entrada === 'string') return { ok: false, erro: entrada }
  if (entrada.situacao !== 'devolvida') return { ok: false, erro: 'Só um pedido devolvido pode ser reenviado.' }
  const conferida = conferir(base, entrada.obraId, dados, false)
  if ('ok' in conferida) return conferida
  if (resposta.trim().length < 3) return { ok: false, erro: 'Escreva a resposta.', erros: { resposta: 'Escreva a resposta.' } }
  const agora = relogio.agora()
  const { motivo: _motivo, decididoPorId: _id, decididoPorNome: _nome, decididoEm: _em, ...resto } = entrada
  const historico = [...(entrada.historico ?? []), { tipo: 'reenviada' as const, em: agora, porNome: entrada.pedidoPorNome, texto: resposta.trim() }]
  return { ok: true, id, base: trocar(base, { ...resto, ...conferida, situacao: 'pendente', reenviadoEm: agora, historico }) }
}

/** Quem pediu desiste do pedido ainda não aprovado. O registro fica, marcado como cancelado. */
export function cancelarTransferencia(base: BaseDados, autorId: string, id: string): Resultado {
  const entrada = meuPedido(base, autorId, id)
  if (typeof entrada === 'string') return { ok: false, erro: entrada }
  if (entrada.situacao !== 'pendente' && entrada.situacao !== 'devolvida') return { ok: false, erro: 'Este pedido não pode mais ser cancelado.' }
  return { ok: true, id, base: trocar(base, { ...entrada, situacao: 'cancelada' }) }
}

/** Exclui uma entrada lançada por engano, se o material dela ainda não foi usado (o saldo não pode ficar negativo). */
export function excluirEstoqueInicial(base: BaseDados, autorId: string, id: string): Resultado {
  const entrada = base.entradasEstoque.find((item) => item.id === id)
  if (!entrada) return { ok: false, erro: 'Entrada não encontrada.' }
  if (!base.usuarios.some((item) => item.id === autorId) || !podeAprovarPedido(base, autorId, entrada.obraId)) return { ok: false, erro: SO_QUEM_APROVA_ESTOQUE }
  const nova: BaseDados = { ...base, entradasEstoque: base.entradasEstoque.filter((item) => item.id !== id) }
  const negativo = entrada.situacao === 'aprovada' ? estoqueDaObra(nova, entrada.obraId).negativo : null
  if (negativo) return { ok: false, erro: `Não dá para excluir: ${negativo} já foi usado e o saldo ficaria negativo.` }
  return { ok: true, base: nova }
}

/** Pedidos de estoque inicial esperando o administrador, nas obras em que ele aprova. */
export function estoqueInicialParaAprovar(base: BaseDados, usuarioId: string): EntradaDeEstoque[] {
  return base.entradasEstoque.filter((item) => item.situacao === 'pendente' && podeAprovarPedido(base, usuarioId, item.obraId)).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))
}

/** Pedidos devolvidos ao engenheiro que pediu. */
export function estoqueInicialDevolvido(base: BaseDados, usuarioId: string): EntradaDeEstoque[] {
  return base.entradasEstoque.filter((item) => item.situacao === 'devolvida' && item.pedidoPorId === usuarioId).sort((a, b) => (a.decididoEm ?? '').localeCompare(b.decididoEm ?? ''))
}
