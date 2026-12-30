import { obraConcluida } from '@/domain/tipos'
import { UNIDADES_DO_ITEM_PROPRIO } from '@/domain/orcamento'
import type { Resultado } from '@/domain/operacoes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { formatarMoeda } from '@/domain/datas'
import type { BaseDados, DestinoPedido, ItemPedido, Material, PagamentoPrevisto, PedidoCompra, Perfil, Relogio, SituacaoOrcamento, Usuario } from '@/domain/tipos'

/**
 * Pedido de compra de uma obra, com o mesmo caminho do orçamento: o engenheiro monta e envia, o administrador aprova ou devolve,
 * o aprovado trava e mudar abre a revisão seguinte. O pedido vai para uma etapa (gasto direto) ou para o estoque da obra.
 * O desconto é em reais e é rateado entre os itens, na proporção do valor de cada um.
 * Nesta fase o pedido ainda não conta como gasto nem como estoque: isso vem com o recebimento.
 */

export const SEM_PERMISSAO_PEDIDO = 'Seu perfil não pode alterar os pedidos de compra desta obra.'
export const SEM_PERMISSAO_APROVAR_PEDIDO = 'Só quem aprova pedidos pode fazer isso.'
export const SEM_PERMISSAO_MATERIAL = 'Seu perfil não pode cadastrar materiais.'
export const SO_QUEM_APROVA_CORRIGE_MATERIAL = 'Só o administrador corrige ou exclui um material que já está na lista.'
const ABERTAS: SituacaoOrcamento[] = ['em_elaboracao', 'aguardando', 'devolvido']
const EDITAVEIS: SituacaoOrcamento[] = ['em_elaboracao', 'devolvido']

function arredondar(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100
}

export function tituloDoPedido(numero: number): string {
  return `Pedido ${numero}`
}

// ---------------------------------------------------------------- permissões

function ator(base: BaseDados, usuarioId: string): { usuario: Usuario; perfil: Perfil } | null {
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  const perfil = usuario ? base.perfis.find((item) => item.id === usuario.perfilId) : undefined
  return usuario && perfil ? { usuario, perfil } : null
}

function permitido(base: BaseDados, usuarioId: string, obraId: string, acao: 'ver' | 'lancar' | 'aprovar'): { usuario: Usuario; perfil: Perfil } | null {
  const atual = ator(base, usuarioId)
  if (!atual) return null
  if (!pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, 'pedidos', acao)) return null
  if (!obrasVisiveis(base, atual.usuario, atual.perfil).some((obra) => obra.id === obraId)) return null
  return atual
}

export const podeVerPedido = (base: BaseDados, usuarioId: string, obraId: string) => permitido(base, usuarioId, obraId, 'ver') !== null

/**
 * Ver os pedidos de compra para receber e conferir notas: vale a permissão de pedidos ou a de recebimento (o encarregado só tem a segunda).
 * Empreitadas, despesas e pagamentos continuam exigindo `podeVerPedido`.
 */
export function podeConsultarCompras(base: BaseDados, usuarioId: string, obraId: string): boolean {
  if (podeVerPedido(base, usuarioId, obraId)) return true
  const atual = ator(base, usuarioId)
  if (!atual || !pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, 'recebimento', 'ver')) return false
  return obrasVisiveis(base, atual.usuario, atual.perfil).some((obra) => obra.id === obraId)
}
export const podeEditarPedido = (base: BaseDados, usuarioId: string, obraId: string) => permitido(base, usuarioId, obraId, 'lancar') !== null
export const podeAprovarPedido = (base: BaseDados, usuarioId: string, obraId: string) => permitido(base, usuarioId, obraId, 'aprovar') !== null

/** Materiais não pertencem a uma obra: vale a permissão geral de pedidos. */
export function podeVerMateriais(base: BaseDados, usuarioId: string): boolean {
  const atual = ator(base, usuarioId)
  return Boolean(atual && pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, 'pedidos', 'ver'))
}

export function podeEditarMateriais(base: BaseDados, usuarioId: string): boolean {
  const atual = ator(base, usuarioId)
  return Boolean(atual && pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, 'pedidos', 'lancar'))
}

// ---------------------------------------------------------------- materiais

/** Qualquer engenheiro cadastra material novo; corrigir ou excluir um que já existe é de quem aprova pedidos (o administrador). */
export function podeCorrigirMateriais(base: BaseDados, usuarioId: string): boolean {
  const atual = ator(base, usuarioId)
  return Boolean(atual && pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, 'pedidos', 'aprovar'))
}

export type EntradaMaterial = { id?: string | null; nome: string; unidade: string; codigoSinapi: string; tipoId?: string | null }

/** Nome sem acento, em minúsculas e sem espaços sobrando, para achar o material repetido. */
export function chaveDoMaterial(nome: string): string {
  return nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

export function salvarMaterial(base: BaseDados, autorId: string, entrada: EntradaMaterial, relogio: Relogio): Resultado {
  if (!podeEditarMateriais(base, autorId)) return { ok: false, erro: SEM_PERMISSAO_MATERIAL }
  if (entrada.id && !podeCorrigirMateriais(base, autorId)) return { ok: false, erro: SO_QUEM_APROVA_CORRIGE_MATERIAL }
  const nome = entrada.nome.trim().replace(/\s+/g, ' ')
  const erros: Record<string, string> = {}
  if (!nome) erros.nome = 'Informe o nome do material.'
  else if (base.materiais.some((item) => item.id !== entrada.id && chaveDoMaterial(item.nome) === chaveDoMaterial(nome))) erros.nome = 'Este material já está na lista.'
  if (!UNIDADES_DO_ITEM_PROPRIO.some((item) => item.valor === entrada.unidade)) erros.unidade = 'Escolha a unidade na lista.'
  const codigo = entrada.codigoSinapi.trim()
  if (codigo && !/^\d{1,10}$/.test(codigo)) erros.codigoSinapi = 'O código da SINAPI tem só números.'
  const existente = entrada.id ? base.materiais.find((item) => item.id === entrada.id) : null
  const tipoId = entrada.tipoId === undefined ? existente?.tipoId : entrada.tipoId
  // Com tipos cadastrados, todo material leva um.
  if (base.tiposMaterial.length > 0 && !base.tiposMaterial.some((item) => item.id === tipoId)) erros.tipoId = 'Escolha o tipo do material.'
  if (Object.keys(erros).length) return { ok: false, erro: Object.values(erros)[0]!, erros }
  if (entrada.id && !existente) return { ok: false, erro: 'Material não encontrado.' }
  const material: Material = { id: existente?.id ?? relogio.novoId(), nome, unidade: entrada.unidade, codigoSinapi: codigo || null, ...(tipoId ? { tipoId } : {}), ...(existente?.inativo ? { inativo: true } : {}) }
  const materiais = existente ? base.materiais.map((item) => (item.id === material.id ? material : item)) : [...base.materiais, material]
  // O nome do material nos pedidos ainda não enviados acompanha a correção.
  const pedidos = existente
    ? base.pedidos.map((pedido) => (EDITAVEIS.includes(pedido.situacao)
      ? { ...pedido, itens: pedido.itens.map((item) => (item.materialId === material.id ? { ...item, nome: material.nome, unidade: material.unidade } : item)) }
      : pedido))
    : base.pedidos
  return { ok: true, id: material.id, base: { ...base, materiais, pedidos } }
}

/** Inativar tira o material da escolha nos pedidos novos; o histórico dos pedidos já feitos não muda. Só o administrador. */
export function definirMaterialAtivo(base: BaseDados, autorId: string, materialId: string, ativo: boolean): Resultado {
  if (!podeEditarMateriais(base, autorId)) return { ok: false, erro: SEM_PERMISSAO_MATERIAL }
  if (!podeCorrigirMateriais(base, autorId)) return { ok: false, erro: SO_QUEM_APROVA_CORRIGE_MATERIAL }
  if (!base.materiais.some((item) => item.id === materialId)) return { ok: false, erro: 'Material não encontrado.' }
  const materiais = base.materiais.map((item) => {
    if (item.id !== materialId) return item
    const { inativo: _antigo, ...resto } = item
    return ativo ? resto : { ...resto, inativo: true }
  })
  return { ok: true, id: materialId, base: { ...base, materiais } }
}

export function excluirMaterial(base: BaseDados, autorId: string, materialId: string): Resultado {
  if (!podeEditarMateriais(base, autorId)) return { ok: false, erro: SEM_PERMISSAO_MATERIAL }
  if (!podeCorrigirMateriais(base, autorId)) return { ok: false, erro: SO_QUEM_APROVA_CORRIGE_MATERIAL }
  if (!base.materiais.some((item) => item.id === materialId)) return { ok: false, erro: 'Material não encontrado.' }
  if (base.pedidos.some((pedido) => pedido.itens.some((item) => item.materialId === materialId))) {
    return { ok: false, erro: 'Este material está em pedidos e não pode ser excluído.' }
  }
  if (base.despesas.some((despesa) => despesa.materiais?.some((item) => item.materialId === materialId))) {
    return { ok: false, erro: 'Este material está em despesas e não pode ser excluído.' }
  }
  return { ok: true, base: { ...base, materiais: base.materiais.filter((item) => item.id !== materialId) } }
}

/** Ativos primeiro, em ordem alfabética; os inativos vão para o fim. */
export function materiaisOrdenados(base: Pick<BaseDados, 'materiais'>): Material[] {
  return [...base.materiais].sort((a, b) => Number(Boolean(a.inativo)) - Number(Boolean(b.inativo)) || a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** Itens do pedido cujo material foi inativado. Pedido já aprovado é histórico e não conta. */
export function itensComMaterialInativo(base: Pick<BaseDados, 'materiais'>, itens: ItemPedido[]): ItemPedido[] {
  return itens.filter((item) => base.materiais.find((material) => material.id === item.materialId)?.inativo)
}

// ---------------------------------------------------------------- valores

export function subtotalDoItem(item: ItemPedido): number {
  return arredondar(item.quantidade * item.precoUnitario)
}

export type TotaisDoPedido = { subtotal: number; desconto: number; total: number }

export function totaisDoPedido(pedido: Pick<PedidoCompra, 'itens' | 'desconto'>): TotaisDoPedido {
  const subtotal = arredondar(pedido.itens.reduce((soma, item) => soma + subtotalDoItem(item), 0))
  const desconto = Math.min(arredondar(Math.max(0, pedido.desconto || 0)), subtotal)
  return { subtotal, desconto, total: arredondar(subtotal - desconto) }
}

export type ItemComDesconto = { item: ItemPedido; bruto: number; desconto: number; liquido: number; precoLiquido: number }

/**
 * Rateia o desconto entre os itens na proporção do valor de cada um. O último item fica com o que sobrar do arredondamento,
 * para a soma bater exatamente com o desconto do pedido.
 */
export function itensComDesconto(pedido: Pick<PedidoCompra, 'itens' | 'desconto'>): ItemComDesconto[] {
  const { subtotal, desconto } = totaisDoPedido(pedido)
  let restante = desconto
  return pedido.itens.map((item, indice) => {
    const bruto = subtotalDoItem(item)
    const ultimo = indice === pedido.itens.length - 1
    const parte = subtotal > 0 ? (ultimo ? restante : Math.min(restante, arredondar((desconto * bruto) / subtotal))) : 0
    restante = arredondar(restante - parte)
    const liquido = arredondar(bruto - parte)
    return { item, bruto, desconto: parte, liquido, precoLiquido: item.quantidade > 0 ? arredondar(liquido / item.quantidade) : item.precoUnitario }
  })
}

// ---------------------------------------------------------------- consultas

export type GrupoPedido = { numero: number; revisoes: PedidoCompra[]; aberto: PedidoCompra | null; vigente: PedidoCompra | null }

export function revisoesDaObra(base: Pick<BaseDados, 'pedidos'>, obraId: string): PedidoCompra[] {
  return base.pedidos.filter((item) => item.obraId === obraId).sort((a, b) => a.numero - b.numero || a.revisao - b.revisao)
}

/** Um grupo por pedido da obra: a revisão em andamento e a aprovada que vale. */
export function gruposDePedidos(base: Pick<BaseDados, 'pedidos'>, obraId: string): GrupoPedido[] {
  const revisoes = revisoesDaObra(base, obraId)
  return [...new Set(revisoes.map((item) => item.numero))].map((numero) => {
    const doNumero = revisoes.filter((item) => item.numero === numero)
    return {
      numero,
      revisoes: doNumero,
      aberto: doNumero.find((item) => ABERTAS.includes(item.situacao)) ?? null,
      vigente: doNumero.find((item) => item.situacao === 'aprovado') ?? null,
    }
  })
}

/** O que a lista mostra de cada pedido: a revisão em andamento, senão a aprovada. */
export function pedidoMostrado(grupo: GrupoPedido): PedidoCompra | null {
  return grupo.aberto ?? grupo.vigente
}

export function aguardandoAprovacaoPedido(base: Pick<BaseDados, 'pedidos'>): PedidoCompra[] {
  return base.pedidos.filter((item) => item.situacao === 'aguardando').sort((a, b) => (a.enviadoEm ?? '').localeCompare(b.enviadoEm ?? ''))
}

/** Pedidos esperando decisão, nas obras em que a pessoa pode aprovar. */
export function pedidosParaAprovar(base: BaseDados, usuarioId: string): PedidoCompra[] {
  return aguardandoAprovacaoPedido(base).filter((item) => podeAprovarPedido(base, usuarioId, item.obraId))
}

/** Pedidos devolvidos, nas obras em que a pessoa pode corrigir. Quem devolveu não recebe o aviso do que ele mesmo devolveu. */
export function pedidosDevolvidos(base: BaseDados, usuarioId: string): PedidoCompra[] {
  return base.pedidos
    .filter((item) => item.situacao === 'devolvido' && item.decididoPorId !== usuarioId && podeEditarPedido(base, usuarioId, item.obraId))
    .sort((a, b) => (a.decididoEm ?? '').localeCompare(b.decididoEm ?? ''))
}

export function rotuloDoDestino(base: Pick<BaseDados, 'etapas'>, destino: DestinoPedido | null): string {
  if (!destino) return 'Destino não escolhido'
  if (destino.tipo === 'estoque') return 'Estoque da obra'
  if (destino.tipo === 'pos_obra') return 'Pós-obra'
  return base.etapas.find((item) => item.id === destino.etapaId)?.nome ?? 'Etapa'
}

/** Resumo dos destinos dos itens: um nome, ou o primeiro e quantos mais. */
export function resumoDosDestinos(base: Pick<BaseDados, 'etapas'>, itens: ItemPedido[]): string {
  const rotulos = [...new Set(itens.map((item) => rotuloDoDestino(base, item.destino)))]
  if (rotulos.length === 0) return 'Sem itens'
  if (rotulos.length === 1) return rotulos[0]!
  const mais = rotulos.length - 1
  return `${rotulos[0]} e mais ${mais} ${mais === 1 ? 'destino' : 'destinos'}`
}

/** Pessoas do Cadastro de parceiros que vendem material. */
export function fornecedoresDeMaterial(base: Pick<BaseDados, 'pessoas'>) {
  return base.pessoas.filter((pessoa) => pessoa.papeis.includes('MATERIAL')).sort((a, b) => nomeDaPessoa(a).localeCompare(nomeDaPessoa(b), 'pt-BR'))
}

export function nomeDaPessoa(pessoa: { nome: string; razaoSocial: string; nomeFantasia: string }): string {
  return pessoa.nomeFantasia || pessoa.razaoSocial || pessoa.nome
}

// ---------------------------------------------------------------- validação

export type EntradaPedido = {
  fornecedorId: string | null
  itens: ItemPedido[]
  desconto: number
  observacao: string
  /** Atendimento de pós-obra a que o material pertence (opcional). */
  atendimentoId?: string | null
  /** Condição e parcelas de pagamento já negociadas com o fornecedor. Obrigatório para gravar. */
  pagamento: PagamentoPrevisto | null
}

const dataIsoValida = (iso: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const [ano, mes, dia] = iso.split('-').map(Number) as [number, number, number]
  const data = new Date(Date.UTC(ano, mes - 1, dia))
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia
}

/** A condição é obrigatória e cada parcela precisa de data (menos a da entrega) e de valor. A soma só é cobrada ao enviar. */
function erroNoPagamento(pagamento: PagamentoPrevisto | null): string | null {
  if (!pagamento || !pagamento.condicaoNome.trim()) return 'Escolha a condição de pagamento.'
  if (pagamento.parcelas.length === 0) return 'A condição de pagamento precisa de ao menos uma parcela.'
  for (const parcela of pagamento.parcelas) {
    if (!Number.isFinite(parcela.valor) || parcela.valor < 0) return `${parcela.rotulo}: o valor da parcela não pode ser negativo.`
    if (!parcela.naEntrega && !dataIsoValida(parcela.data)) return `${parcela.rotulo}: informe a data de vencimento.`
  }
  return null
}

function erroAoSalvar(base: BaseDados, obraId: string, entrada: EntradaPedido): string | null {
  if (entrada.fornecedorId && !fornecedoresDeMaterial(base).some((pessoa) => pessoa.id === entrada.fornecedorId)) {
    return 'O fornecedor não está no cadastro de parceiros como fornecedor de material.'
  }
  const ids = new Set<string>()
  for (const [indice, item] of entrada.itens.entries()) {
    const nome = `Item ${indice + 1}`
    if (ids.has(item.id)) return `${nome}: o item aparece duas vezes.`
    ids.add(item.id)
    if (!base.materiais.some((material) => material.id === item.materialId)) return `${nome}: o material não está na lista de materiais.`
    if (!Number.isFinite(item.quantidade) || item.quantidade < 0) return `${nome}: a quantidade não pode ser negativa.`
    if (!Number.isFinite(item.precoUnitario) || item.precoUnitario < 0) return `${nome}: o preço não pode ser negativo.`
    if (item.destino?.tipo !== 'pos_obra' && base.obras.find((o) => o.id === obraId)?.status === 'EMPREENDIMENTO FINALIZADO') return `${nome}: empreendimento finalizado só aceita pedido de pós-obra.`
    if (item.destino?.tipo === 'pos_obra' && !obraConcluida(base.obras.find((o) => o.id === obraId) ?? { status: 'EM EXECUÇÃO' })) return `${nome}: pós-obra só vale para obra concluída.`
    if (item.destino?.tipo === 'etapa') {
      const etapaId = item.destino.etapaId
      if (!base.etapas.some((etapa) => etapa.id === etapaId && etapa.obraId === obraId)) return `${nome}: a etapa escolhida não é desta obra.`
    }
  }
  if (entrada.atendimentoId && !base.atendimentosPosObra.some((item) => item.id === entrada.atendimentoId && item.obraId === obraId)) return 'Este atendimento não é desta obra.'
  if (!Number.isFinite(entrada.desconto) || entrada.desconto < 0) return 'O desconto não pode ser negativo.'
  if (entrada.desconto > totaisDoPedido(entrada).subtotal + 0.005) return 'O desconto não pode ser maior que o valor dos itens.'
  return null
}

/** Uma revisão não pode tirar um item que já chegou, nem baixar a quantidade abaixo do que já foi recebido. */
function erroComRecebido(base: BaseDados, obraId: string, numero: number, itens: ItemPedido[]): string | null {
  const recebido = new Map<string, number>()
  for (const registro of base.recebimentos) {
    if (registro.obraId !== obraId || registro.numeroPedido !== numero || registro.tipo !== 'entrega') continue
    for (const linha of registro.itens) recebido.set(linha.itemId, (recebido.get(linha.itemId) ?? 0) + linha.quantidade)
  }
  const nomes = new Map<string, string>()
  for (const pedido of base.pedidos) for (const item of pedido.itens) nomes.set(item.id, item.nome)
  for (const [itemId, quantidade] of recebido) {
    const atual = itens.find((item) => item.id === itemId)
    const nome = nomes.get(itemId) ?? 'Item'
    if (!atual) return `${nome}: já chegou material deste item, então ele não pode sair do pedido.`
    if (atual.quantidade + 0.00001 < quantidade) return `${nome}: já chegaram ${quantidade.toLocaleString('pt-BR')}, então a quantidade não pode ficar menor que isso.`
  }
  return null
}

/** Enviar exige pedido completo: fornecedor, ao menos um item, e todos com destino, quantidade e preço. */
export function problemasParaEnviarPedido(pedido: Pick<PedidoCompra, 'fornecedorId' | 'itens' | 'desconto' | 'pagamento'>, base?: Pick<BaseDados, 'materiais'>): string[] {
  const problemas: string[] = []
  if (!pedido.fornecedorId) problemas.push('Escolha o fornecedor.')
  if (pedido.itens.length === 0) problemas.push('Inclua ao menos um item no pedido.')
  for (const [indice, item] of pedido.itens.entries()) {
    if (base && itensComMaterialInativo(base, [item]).length) problemas.push(`Item ${indice + 1} (${item.nome}): este material está inativo. Tire o item do pedido.`)
    if (!item.destino) problemas.push(`Item ${indice + 1} (${item.nome}): escolha o destino.`)
    if (!(item.quantidade > 0)) problemas.push(`Item ${indice + 1} (${item.nome}): informe a quantidade.`)
    if (!(item.precoUnitario > 0)) problemas.push(`Item ${indice + 1} (${item.nome}): informe o preço.`)
  }
  const erroPagamento = erroNoPagamento(pedido.pagamento ?? null)
  if (erroPagamento) problemas.push(erroPagamento)
  else if (pedido.pagamento) {
    const total = totaisDoPedido(pedido).total
    const soma = Math.round(pedido.pagamento.parcelas.reduce((acumulado, parcela) => acumulado + parcela.valor, 0) * 100) / 100
    if (pedido.pagamento.parcelas.some((parcela) => !(parcela.valor > 0))) problemas.push('Informe o valor de cada parcela do pagamento.')
    else if (Math.abs(soma - total) > 0.004) problemas.push(`As parcelas do pagamento somam ${formatarMoeda(soma)} e o pedido ${formatarMoeda(total)}.`)
  }
  return problemas
}

// ---------------------------------------------------------------- operações

function achar(base: BaseDados, pedidoId: string): PedidoCompra | null {
  return base.pedidos.find((item) => item.id === pedidoId) ?? null
}

function trocar(base: BaseDados, novo: PedidoCompra): BaseDados {
  return { ...base, pedidos: base.pedidos.map((item) => (item.id === novo.id ? novo : item)) }
}

function revisaoNova(obraId: string, numero: number, revisao: number, autorId: string, agora: string, id: string): PedidoCompra {
  return {
    id, obraId, numero, revisao, situacao: 'em_elaboracao', fornecedorId: null, itens: [], desconto: 0, observacao: '',
    criadoEm: agora, criadoPorId: autorId, atualizadoEm: agora, atualizadoPorId: autorId,
    enviadoEm: null, enviadoPorId: null, enviadoPorNome: null, decididoEm: null, decididoPorId: null, decididoPorNome: null, motivoDevolucao: null,
    baseadoNaRevisao: null,
  }
}

/**
 * Grava o pedido. Sem `numero`, cria um pedido novo na obra (só aqui ele passa a existir, para não sobrar pedido vazio).
 * Com `numero`, grava na revisão em andamento.
 */
export function salvarPedido(base: BaseDados, autorId: string, obraId: string, numero: number | null, entrada: EntradaPedido, relogio: Relogio): Resultado {
  if (!base.obras.some((item) => item.id === obraId)) return { ok: false, erro: 'Obra não encontrada.' }
  const atual = permitido(base, autorId, obraId, 'lancar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO_PEDIDO }
  const erro = erroAoSalvar(base, obraId, entrada) ?? (numero === null ? null : erroComRecebido(base, obraId, numero, entrada.itens))
  if (erro) return { ok: false, erro }
  const erroDoPagamento = erroNoPagamento(entrada.pagamento)
  if (erroDoPagamento) return { ok: false, erro: erroDoPagamento, erros: { condicao: erroDoPagamento } }
  const agora = relogio.agora()
  const dados = { fornecedorId: entrada.fornecedorId, itens: entrada.itens, desconto: entrada.desconto, observacao: entrada.observacao.trim(), pagamento: entrada.pagamento ?? undefined, atendimentoId: entrada.atendimentoId || undefined }
  if (numero === null) {
    const proximo = Math.max(0, ...revisoesDaObra(base, obraId).map((item) => item.numero)) + 1
    const novo = { ...revisaoNova(obraId, proximo, 1, atual.usuario.id, agora, relogio.novoId()), ...dados, ...(base.obras.some((item) => item.id === obraId && item.speBaixadaEm) ? { daMatriz: true } : {}) }
    return { ok: true, id: novo.id, base: { ...base, pedidos: [...base.pedidos, novo] } }
  }
  const grupo = gruposDePedidos(base, obraId).find((item) => item.numero === numero)
  if (!grupo) return { ok: false, erro: 'Pedido não encontrado.' }
  if (!grupo.aberto) return { ok: false, erro: `${tituloDoPedido(numero)} já foi aprovado. Abra uma revisão para corrigi-lo.` }
  if (!EDITAVEIS.includes(grupo.aberto.situacao)) return { ok: false, erro: `${tituloDoPedido(numero)} está aguardando aprovação. Retire o envio para alterar.` }
  const novo: PedidoCompra = { ...grupo.aberto, ...dados, situacao: 'em_elaboracao', atualizadoEm: agora, atualizadoPorId: atual.usuario.id }
  return { ok: true, id: novo.id, base: trocar(base, novo) }
}

/** Pedido que já recebeu material (ou foi encerrado) não é mais revisado: o que chegou vale, e o resto se encerra e se pede de novo. */
export function pedidoJaRecebeu(base: Pick<BaseDados, 'recebimentos'>, obraId: string, numero: number): boolean {
  return base.recebimentos.some((item) => item.obraId === obraId && item.numeroPedido === numero)
}

/** Abre a revisão seguinte de um pedido aprovado, copiando tudo. O aprovado continua valendo até a nova ser aprovada. */
export function abrirRevisaoPedido(base: BaseDados, autorId: string, obraId: string, numero: number, relogio: Relogio): Resultado {
  const atual = permitido(base, autorId, obraId, 'lancar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO_PEDIDO }
  const grupo = gruposDePedidos(base, obraId).find((item) => item.numero === numero)
  if (!grupo) return { ok: false, erro: 'Pedido não encontrado.' }
  if (grupo.aberto) return { ok: false, erro: `${tituloDoPedido(numero)} já tem uma revisão em andamento.` }
  if (!grupo.vigente) return { ok: false, erro: 'Só um pedido aprovado pode ser revisado.' }
  if (pedidoJaRecebeu(base, obraId, numero)) return { ok: false, erro: `${tituloDoPedido(numero)} já recebeu material e não pode mais ser revisado. Se faltar algo, encerre o pedido com o que chegou e faça um pedido novo.` }
  const novo: PedidoCompra = {
    ...revisaoNova(obraId, numero, Math.max(...grupo.revisoes.map((item) => item.revisao)) + 1, atual.usuario.id, relogio.agora(), relogio.novoId()),
    fornecedorId: grupo.vigente.fornecedorId,
    itens: grupo.vigente.itens.map((item) => ({ ...item, destino: item.destino ? { ...item.destino } : null })),
    desconto: grupo.vigente.desconto,
    observacao: grupo.vigente.observacao,
    atendimentoId: grupo.vigente.atendimentoId,
    ...(grupo.vigente.daMatriz ? { daMatriz: true } : {}),
    // O combinado vigente (com os ajustes do administrador) é o ponto de partida da revisão.
    pagamento: (() => {
      const plano = base.planosPagamentoCompra.find((item) => item.obraId === obraId && item.numeroPedido === numero)
      const origem = plano ? { condicaoNome: plano.condicaoNome, parcelas: plano.parcelas } : grupo.vigente.pagamento
      return origem ? { condicaoNome: origem.condicaoNome, parcelas: origem.parcelas.map((parcela) => ({ ...parcela })) } : undefined
    })(),
    baseadoNaRevisao: grupo.vigente.revisao,
  }
  return { ok: true, id: novo.id, base: { ...base, pedidos: [...base.pedidos, novo] } }
}

/** Descarta uma revisão ainda não enviada. */
export function descartarPedido(base: BaseDados, autorId: string, pedidoId: string): Resultado {
  const pedido = achar(base, pedidoId)
  if (!pedido) return { ok: false, erro: 'Pedido não encontrado.' }
  if (!permitido(base, autorId, pedido.obraId, 'lancar')) return { ok: false, erro: SEM_PERMISSAO_PEDIDO }
  if (!EDITAVEIS.includes(pedido.situacao)) return { ok: false, erro: 'Só dá para descartar um pedido que ainda não foi enviado.' }
  return { ok: true, base: { ...base, pedidos: base.pedidos.filter((item) => item.id !== pedidoId) } }
}

export function enviarPedido(base: BaseDados, autorId: string, pedidoId: string, relogio: Relogio): Resultado {
  const pedido = achar(base, pedidoId)
  if (!pedido) return { ok: false, erro: 'Pedido não encontrado.' }
  const atual = permitido(base, autorId, pedido.obraId, 'lancar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO_PEDIDO }
  if (!EDITAVEIS.includes(pedido.situacao)) return { ok: false, erro: 'Este pedido não está em elaboração.' }
  const problemas = problemasParaEnviarPedido(pedido, base)
  if (problemas.length) return { ok: false, erro: `Falta acertar antes de enviar: ${problemas.join(' ')}`, erros: { itens: problemas.join(' ') } }
  const agora = relogio.agora()
  return {
    ok: true,
    id: pedido.id,
    base: trocar(base, { ...pedido, situacao: 'aguardando', enviadoEm: agora, enviadoPorId: atual.usuario.id, enviadoPorNome: atual.usuario.nome, motivoDevolucao: null, atualizadoEm: agora }),
  }
}

/** Quem enviou desfaz o envio enquanto o administrador ainda não decidiu. */
export function retirarEnvioPedido(base: BaseDados, autorId: string, pedidoId: string, relogio: Relogio): Resultado {
  const pedido = achar(base, pedidoId)
  if (!pedido) return { ok: false, erro: 'Pedido não encontrado.' }
  const atual = permitido(base, autorId, pedido.obraId, 'lancar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO_PEDIDO }
  if (pedido.situacao !== 'aguardando') return { ok: false, erro: 'Este pedido não está aguardando aprovação. Talvez já tenha sido decidido: atualize a tela.' }
  if (pedido.enviadoPorId !== atual.usuario.id) return { ok: false, erro: 'Só quem enviou o pedido pode retirar o envio.' }
  return {
    ok: true,
    id: pedido.id,
    base: trocar(base, { ...pedido, situacao: 'em_elaboracao', enviadoEm: null, enviadoPorId: null, enviadoPorNome: null, atualizadoEm: relogio.agora(), atualizadoPorId: atual.usuario.id }),
  }
}

/** Aprova um ou vários pedidos de uma vez. Se algum não puder ser aprovado, nenhum é. */
export function aprovarPedidos(base: BaseDados, autorId: string, pedidoIds: string[], relogio: Relogio): Resultado {
  if (pedidoIds.length === 0) return { ok: false, erro: 'Escolha ao menos um pedido.' }
  const agora = relogio.agora()
  let proxima = base
  for (const id of new Set(pedidoIds)) {
    const pedido = achar(proxima, id)
    if (!pedido) return { ok: false, erro: 'Pedido não encontrado.' }
    const atual = permitido(proxima, autorId, pedido.obraId, 'aprovar')
    if (!atual) return { ok: false, erro: SEM_PERMISSAO_APROVAR_PEDIDO }
    if (pedido.situacao !== 'aguardando') return { ok: false, erro: 'Este pedido não está aguardando aprovação. Talvez o engenheiro tenha retirado o envio: atualize a tela.' }
    const inativos = itensComMaterialInativo(proxima, pedido.itens)
    if (inativos.length) return { ok: false, erro: `${tituloDoPedido(pedido.numero)} tem material inativo (${inativos.map((item) => item.nome).join(', ')}). Devolva o pedido para o engenheiro tirar o item.` }
    proxima = {
      ...proxima,
      pedidos: proxima.pedidos.map((item) => {
        if (item.id === id) return { ...item, situacao: 'aprovado' as const, decididoEm: agora, decididoPorId: atual.usuario.id, decididoPorNome: atual.usuario.nome, motivoDevolucao: null }
        if (item.obraId === pedido.obraId && item.numero === pedido.numero && item.situacao === 'aprovado') return { ...item, situacao: 'substituido' as const }
        return item
      }),
    }
    // O pagamento que o engenheiro negociou vira o combinado do pedido. Se uma parcela do combinado anterior já tem pagamento ligado, ele fica como está.
    if (pedido.pagamento) {
      const anterior = proxima.planosPagamentoCompra.find((item) => item.obraId === pedido.obraId && item.numeroPedido === pedido.numero)
      const travado = anterior && proxima.pagamentosCompra.some((item) => item.obraId === pedido.obraId && item.numeroPedido === pedido.numero && item.parcelaId)
      if (!travado) {
        const plano = { id: anterior?.id ?? relogio.novoId(), obraId: pedido.obraId, numeroPedido: pedido.numero, condicaoNome: pedido.pagamento.condicaoNome, parcelas: pedido.pagamento.parcelas.map((parcela) => ({ ...parcela })) }
        proxima = { ...proxima, planosPagamentoCompra: anterior ? proxima.planosPagamentoCompra.map((item) => (item.id === anterior.id ? plano : item)) : [...proxima.planosPagamentoCompra, plano] }
      }
    }
  }
  return { ok: true, base: proxima }
}

export function devolverPedido(base: BaseDados, autorId: string, pedidoId: string, motivo: string, relogio: Relogio): Resultado {
  const pedido = achar(base, pedidoId)
  if (!pedido) return { ok: false, erro: 'Pedido não encontrado.' }
  const atual = permitido(base, autorId, pedido.obraId, 'aprovar')
  if (!atual) return { ok: false, erro: SEM_PERMISSAO_APROVAR_PEDIDO }
  if (pedido.situacao !== 'aguardando') return { ok: false, erro: 'Este pedido não está aguardando aprovação. Talvez o engenheiro tenha retirado o envio: atualize a tela.' }
  const texto = motivo.trim()
  if (texto.length < 5) return { ok: false, erro: 'Explique o motivo da devolução.', erros: { motivo: 'Explique o motivo da devolução.' } }
  return {
    ok: true,
    id: pedido.id,
    base: trocar(base, { ...pedido, situacao: 'devolvido', decididoEm: relogio.agora(), decididoPorId: atual.usuario.id, decididoPorNome: atual.usuario.nome, motivoDevolucao: texto }),
  }
}
