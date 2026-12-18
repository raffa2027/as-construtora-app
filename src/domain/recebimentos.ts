import { estoqueDaObra, materialQueFicariaNegativo } from '@/domain/estoque'
import type { Resultado } from '@/domain/operacoes'
import { gruposDePedidos, itensComDesconto, podeAprovarPedido, podeConsultarCompras, tituloDoPedido } from '@/domain/pedidos'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { AnexoRecebimento, ArquivoRevisao, BaseDados, DocumentoDoRecebimento, ItemPedido, LinhaRecebida, PedidoCompra, RecebimentoCompra, Relogio } from '@/domain/tipos'

/**
 * Recebimento dos pedidos aprovados. O pedido não muda: cada entrega é um registro com o documento do fornecedor, e o pedido
 * fica aberto, parcial ou fechado conforme o que já chegou. Dá para encerrar o pedido com o que chegou. O material só conta
 * (estoque ou gasto da etapa) a partir do recebimento.
 */

export const SEM_PERMISSAO_RECEBER = 'Seu perfil não pode registrar recebimentos desta obra.'
export const SO_QUEM_APROVA_REMOVE_ANEXO = 'Só o administrador remove um anexo já registrado.'
export const SO_QUEM_APROVA_DESFAZ_RECEBIMENTO = 'Só o administrador exclui um recebimento já registrado.'

export const ROTULO_DOCUMENTO: Record<DocumentoDoRecebimento, string> = {
  nota_fiscal: 'Nota fiscal',
  pedido_venda: 'Pedido de venda',
}

export const OPCOES_DOCUMENTO = (Object.keys(ROTULO_DOCUMENTO) as DocumentoDoRecebimento[]).map((valor) => ({ valor, rotulo: ROTULO_DOCUMENTO[valor] }))

export type EstadoDoRecebimento = 'aberto' | 'parcial' | 'fechado' | 'encerrado'

export const ROTULO_ESTADO: Record<EstadoDoRecebimento, string> = {
  aberto: 'Aguardando entrega',
  parcial: 'Entrega parcial',
  fechado: 'Recebido',
  encerrado: 'Encerrado',
}

function arredondar(valor: number, casas = 2): number {
  const fator = 10 ** casas
  return Math.round((valor + Number.EPSILON) * fator) / fator
}

/**
 * Dar entrada no material de um pedido é uma permissão própria (recebimento), separada de criar ou editar pedido: o encarregado
 * recebe sem poder mexer nos pedidos. Precisa também ver os pedidos da obra, para escolher a qual dar entrada.
 */
export function podeReceber(base: BaseDados, usuarioId: string, obraId: string): boolean {
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  const perfil = usuario ? base.perfis.find((item) => item.id === usuario.perfilId) : undefined
  if (!usuario || !perfil) return false
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'recebimento', 'lancar')) return false
  return podeConsultarCompras(base, usuarioId, obraId) && obrasVisiveis(base, usuario, perfil).some((obra) => obra.id === obraId)
}
export const podeDesfazerRecebimento = podeAprovarPedido

export function recebimentosDoPedido(base: Pick<BaseDados, 'recebimentos'>, obraId: string, numero: number): RecebimentoCompra[] {
  return base.recebimentos
    .filter((item) => item.obraId === obraId && item.numeroPedido === numero)
    .sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm))
}

export type ItemRecebido = { item: ItemPedido; pedido: number; recebido: number; pendente: number }

/** Texto da etiqueta: o encerramento diz se chegou algo ("Encerrado parcial") ou nada ("Encerrado sem entrega"). */
export function rotuloDoRecebimento(situacao: SituacaoDoRecebimento): string {
  if (situacao.estado !== 'encerrado') return ROTULO_ESTADO[situacao.estado]
  return situacao.itens.some((linha) => linha.recebido > 0) ? 'Encerrado parcial' : 'Encerrado sem entrega'
}

export type SituacaoDoRecebimento = {
  estado: EstadoDoRecebimento
  itens: ItemRecebido[]
  /** Valor do que já chegou, com o desconto do pedido rateado. */
  valorRecebido: number
  encerramento: RecebimentoCompra | null
}

/** Quanto de cada item já chegou, e em que pé está o pedido. `pedido` é a revisão aprovada que vale. */
export function situacaoDoRecebimento(base: Pick<BaseDados, 'recebimentos'>, pedido: PedidoCompra): SituacaoDoRecebimento {
  const registros = recebimentosDoPedido(base, pedido.obraId, pedido.numero)
  const entregas = registros.filter((item) => item.tipo === 'entrega')
  const encerramento = registros.find((item) => item.tipo === 'encerramento') ?? null
  const rateio = itensComDesconto(pedido)
  let valorRecebido = 0
  const itens = pedido.itens.map((item, indice): ItemRecebido => {
    const recebido = arredondar(entregas.reduce((soma, entrega) => soma + entrega.itens.filter((linha) => linha.itemId === item.id).reduce((s, linha) => s + linha.quantidade, 0), 0), 4)
    valorRecebido += recebido * (rateio[indice]?.precoLiquido ?? item.precoUnitario)
    return { item, pedido: item.quantidade, recebido, pendente: Math.max(0, arredondar(item.quantidade - recebido, 4)) }
  })
  const completo = itens.every((linha) => linha.pendente === 0)
  const algum = itens.some((linha) => linha.recebido > 0)
  const estado: EstadoDoRecebimento = encerramento ? 'encerrado' : completo ? 'fechado' : algum ? 'parcial' : 'aberto'
  return { estado, itens, valorRecebido: arredondar(valorRecebido), encerramento }
}

export type EntradaRecebimento = {
  documento: DocumentoDoRecebimento | null
  numeroDocumento: string
  /** aaaa-mm-dd */
  data: string
  itens: { itemId: string; quantidade: number }[]
  observacao: string
  /** Valor da nota ou do pedido de venda (opcional). */
  valorDocumento?: number | null
  /** Fotos ou PDFs do documento, já guardados no aparelho. */
  anexos?: ArquivoRevisao[]
}

export function dataValida(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const [ano, mes, dia] = iso.split('-').map(Number) as [number, number, number]
  const data = new Date(Date.UTC(ano, mes - 1, dia))
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia
}

function vigenteDoPedido(base: BaseDados, obraId: string, numero: number): PedidoCompra | null {
  return gruposDePedidos(base, obraId).find((item) => item.numero === numero)?.vigente ?? null
}

function atorQueRecebe(base: BaseDados, autorId: string, obraId: string) {
  if (!podeReceber(base, autorId, obraId)) return null
  return base.usuarios.find((item) => item.id === autorId) ?? null
}

type Preparada = { ok: true; numeroDocumento: string; itens: LinhaRecebida[] } | { ok: false; erro: string; erros?: Record<string, string> }

/**
 * Confere os dados de uma entrega (nova ou corrigida) e monta as linhas, guardando o material, o destino e o preço de cada item
 * no momento do recebimento. Ao corrigir, `existente` é a própria entrega: o que ela já trouxe não conta como recebido.
 */
function prepararEntrega(base: BaseDados, obraId: string, pedido: PedidoCompra, entrada: EntradaRecebimento, existente: RecebimentoCompra | null): Preparada {
  const situacao = situacaoDoRecebimento({ recebimentos: base.recebimentos.filter((item) => item.id !== existente?.id) }, pedido)
  const erros: Record<string, string> = {}
  if (!entrada.documento) erros.documento = 'Escolha o documento: nota fiscal ou pedido de venda.'
  const numeroDocumento = entrada.numeroDocumento.trim()
  if (!numeroDocumento) erros.numeroDocumento = 'Informe o número do documento.'
  if (!dataValida(entrada.data)) erros.data = 'Informe a data do documento.'
  if (entrada.valorDocumento != null && !(Number.isFinite(entrada.valorDocumento) && entrada.valorDocumento >= 0)) erros.valorDocumento = 'Valor da nota inválido.'
  if (Object.keys(erros).length) return { ok: false, erro: Object.values(erros)[0]!, erros }
  const jaRegistrado = base.recebimentos.some((item) => (
    item.id !== existente?.id && item.tipo === 'entrega' && item.obraId === obraId && item.documento === entrada.documento && item.numeroDocumento.toLowerCase() === numeroDocumento.toLowerCase()
    && base.pedidos.some((p) => p.obraId === obraId && p.numero === item.numeroPedido && p.fornecedorId === pedido.fornecedorId)
  ))
  if (jaRegistrado) return { ok: false, erro: `${ROTULO_DOCUMENTO[entrada.documento!]} ${numeroDocumento} deste fornecedor já foi registrada.`, erros: { numeroDocumento: 'Este número já foi registrado.' } }
  const linhas = entrada.itens.filter((linha) => linha.quantidade > 0)
  if (linhas.length === 0) return { ok: false, erro: 'Informe a quantidade recebida de ao menos um item.' }
  const rateio = itensComDesconto(pedido)
  const itens: LinhaRecebida[] = []
  for (const linha of linhas) {
    const indice = pedido.itens.findIndex((item) => item.id === linha.itemId)
    const alvo = situacao.itens.find((item) => item.item.id === linha.itemId)
    if (indice < 0 || !alvo) return { ok: false, erro: 'Há um item que não é deste pedido.' }
    if (!Number.isFinite(linha.quantidade)) return { ok: false, erro: `${alvo.item.nome}: quantidade inválida.` }
    if (linha.quantidade > alvo.pendente + 0.00001) {
      return { ok: false, erro: `${alvo.item.nome}: só faltam chegar ${alvo.pendente.toLocaleString('pt-BR')} ${alvo.item.unidade.toLowerCase()}. Para receber mais, abra uma revisão do pedido.` }
    }
    const antiga = existente?.itens.find((item) => item.itemId === linha.itemId)
    const item = pedido.itens[indice]!
    itens.push({
      itemId: linha.itemId, quantidade: arredondar(linha.quantidade, 4), materialId: antiga?.materialId ?? item.materialId, nome: antiga?.nome ?? item.nome,
      unidade: antiga?.unidade ?? item.unidade, destino: antiga?.destino !== undefined ? antiga.destino : item.destino,
      precoLiquido: antiga?.precoLiquido ?? rateio[indice]?.precoLiquido ?? item.precoUnitario,
    })
  }
  return { ok: true, numeroDocumento, itens }
}

/** O valor da nota só é guardado quando foi informado e é maior que zero. */
function valorDoDocumento(entrada: Pick<EntradaRecebimento, 'valorDocumento'>): { valorDocumento?: number } {
  return entrada.valorDocumento && entrada.valorDocumento > 0 ? { valorDocumento: arredondar(entrada.valorDocumento, 2) } : {}
}

/** O que o pedido manda cobrar pelo que chegou nesta entrega: quantidade × preço líquido (já com o desconto do pedido). */
export function valorPeloPedidoDaEntrega(registro: Pick<RecebimentoCompra, 'itens'>): number {
  return arredondar(registro.itens.reduce((soma, linha) => soma + linha.quantidade * (linha.precoLiquido ?? 0), 0), 2)
}

/** Registra uma entrega. Só vale para pedido aprovado e aberto, e nunca além do que falta chegar. */
export function registrarRecebimento(base: BaseDados, autorId: string, obraId: string, numero: number, entrada: EntradaRecebimento, relogio: Relogio): Resultado {
  const autor = atorQueRecebe(base, autorId, obraId)
  if (!autor) return { ok: false, erro: SEM_PERMISSAO_RECEBER }
  const pedido = vigenteDoPedido(base, obraId, numero)
  if (!pedido) return { ok: false, erro: 'Só dá para receber um pedido já aprovado.' }
  const situacao = situacaoDoRecebimento(base, pedido)
  if (situacao.estado === 'encerrado') return { ok: false, erro: `${tituloDoPedido(numero)} foi encerrado. Peça ao administrador para excluir o encerramento se ainda vai chegar material.` }
  if (situacao.estado === 'fechado') return { ok: false, erro: `${tituloDoPedido(numero)} já foi recebido por inteiro.` }
  const preparada = prepararEntrega(base, obraId, pedido, entrada, null)
  if (!preparada.ok) return preparada
  const registro: RecebimentoCompra = {
    id: relogio.novoId(), obraId, numeroPedido: numero, tipo: 'entrega', documento: entrada.documento, numeroDocumento: preparada.numeroDocumento,
    ...valorDoDocumento(entrada), data: entrada.data, itens: preparada.itens, observacao: entrada.observacao.trim(), anexos: [], criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome,
  }
  registro.anexos = (entrada.anexos ?? []).map((arquivo) => novoAnexo(arquivo, autor, relogio))
  return { ok: true, id: registro.id, base: { ...base, recebimentos: [...base.recebimentos, registro] } }
}

/** Dia (no fuso do aparelho) de um instante, como aaaa-mm-dd. */
function diaLocal(iso: string): string {
  const data = new Date(iso)
  const dois = (n: number) => String(n).padStart(2, '0')
  return `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`
}

/** Há um pedido de correção do administrador esperando o engenheiro. */
export const correcaoEmAberto = (registro: Pick<RecebimentoCompra, 'correcaoPedida'>) => Boolean(registro.correcaoPedida && !registro.correcaoPedida.semErro)

export const ENTREGA_TRAVADA = 'Esta entrega já tem pagamento do pedido ou saída de estoque do material. Só o administrador pode corrigir.'

/** Já houve pagamento do pedido, ou saída de estoque de algum material desta entrega: daí em diante só o administrador mexe. */
export function entregaTravada(base: Pick<BaseDados, 'pagamentosCompra' | 'saidasEstoque'>, registro: RecebimentoCompra): boolean {
  if (base.pagamentosCompra.some((pagamento) => pagamento.obraId === registro.obraId && pagamento.numeroPedido === registro.numeroPedido)) return true
  const materiais = new Set(registro.itens.map((linha) => linha.materialId).filter(Boolean))
  return base.saidasEstoque.some((saida) => saida.obraId === registro.obraId && materiais.has(saida.materialId))
}

/** Guarda o que a entrega era antes da correção. A feita pelo administrador já nasce conferida. */
function registrarCorrecao(base: BaseDados, registro: RecebimentoCompra, autor: { id: string; nome: string }, agora: string): RecebimentoCompra['correcoes'] {
  const { documento, numeroDocumento, valorDocumento, data, itens, observacao } = registro
  return [...(registro.correcoes ?? []), {
    em: agora, porId: autor.id, porNome: autor.nome,
    antes: { documento, numeroDocumento, ...(valorDocumento !== undefined ? { valorDocumento } : {}), data, itens, observacao },
    ...(podeDesfazerRecebimento(base, autor.id, registro.obraId) ? { conferidaEm: agora } : {}),
  }]
}

/** Entregas corrigidas por outra pessoa que o administrador ainda não conferiu. É o que gera o alerta. */
export function entregasComCorrecaoParaConferir(base: BaseDados, usuarioId: string): RecebimentoCompra[] {
  return base.recebimentos
    .filter((item) => item.tipo === 'entrega' && podeDesfazerRecebimento(base, usuarioId, item.obraId) && (item.correcoes ?? []).some((correcao) => !correcao.conferidaEm && correcao.porId !== usuarioId))
    .sort((a, b) => (a.corrigidoEm ?? '').localeCompare(b.corrigidoEm ?? ''))
}

/** O administrador viu o que mudou nas correções e aceita: o alerta some. */
export function conferirCorrecoes(base: BaseDados, autorId: string, recebimentoId: string, relogio: Relogio): Resultado {
  const registro = base.recebimentos.find((item) => item.id === recebimentoId)
  if (!registro || registro.tipo !== 'entrega') return { ok: false, erro: 'Recebimento não encontrado.' }
  if (!podeDesfazerRecebimento(base, autorId, registro.obraId)) return { ok: false, erro: 'Só quem aprova pedido confere as correções.' }
  const agora = relogio.agora()
  const novo: RecebimentoCompra = { ...registro, correcoes: (registro.correcoes ?? []).map((correcao) => (correcao.conferidaEm ? correcao : { ...correcao, conferidaEm: agora })) }
  return { ok: true, id: registro.id, base: { ...base, recebimentos: base.recebimentos.map((item) => (item.id === registro.id ? novo : item)) } }
}

/** O administrador corrige sempre; o engenheiro corrige a própria entrega no mesmo dia, ou qualquer uma que o administrador pediu para corrigir. */
export function podeCorrigirRecebimento(base: BaseDados, usuarioId: string, registro: RecebimentoCompra, agora: string): boolean {
  if (registro.tipo !== 'entrega') return false
  if (podeDesfazerRecebimento(base, usuarioId, registro.obraId)) return true
  if (!podeReceber(base, usuarioId, registro.obraId)) return false
  if (correcaoEmAberto(registro)) return true
  if (entregaTravada(base, registro)) return false
  return registro.criadoPorId === usuarioId && diaLocal(registro.criadoEm) === diaLocal(agora)
}

/**
 * Corrige documento, número, data, quantidades e observação de uma entrega. Os anexos ficam. Como a entrega muda o estoque
 * e o gasto da etapa, a correção é recusada se deixasse o saldo de algum material negativo (o material já foi usado em saídas).
 */
export function corrigirRecebimento(base: BaseDados, autorId: string, recebimentoId: string, entrada: EntradaRecebimento, relogio: Relogio): Resultado {
  const registro = base.recebimentos.find((item) => item.id === recebimentoId)
  if (!registro || registro.tipo !== 'entrega') return { ok: false, erro: 'Recebimento não encontrado.' }
  const autor = atorQueRecebe(base, autorId, registro.obraId)
  if (!autor) return { ok: false, erro: SEM_PERMISSAO_RECEBER }
  if (!podeCorrigirRecebimento(base, autorId, registro, relogio.agora())) return { ok: false, erro: !podeDesfazerRecebimento(base, autorId, registro.obraId) && !correcaoEmAberto(registro) && entregaTravada(base, registro) ? ENTREGA_TRAVADA : 'Esta entrega só pode ser corrigida por quem a registrou, no mesmo dia. Peça ao administrador.' }
  const pedido = vigenteDoPedido(base, registro.obraId, registro.numeroPedido)
  if (!pedido) return { ok: false, erro: 'O pedido desta entrega não está mais aprovado.' }
  const preparada = prepararEntrega(base, registro.obraId, pedido, entrada, registro)
  if (!preparada.ok) return preparada
  const nova: RecebimentoCompra = {
    ...registro, diferencaConferida: undefined, correcaoPedida: undefined, documento: entrada.documento, numeroDocumento: preparada.numeroDocumento, valorDocumento: valorDoDocumento(entrada).valorDocumento, data: entrada.data, itens: preparada.itens,
    observacao: entrada.observacao.trim(), corrigidoEm: relogio.agora(), corrigidoPorNome: autor.nome, correcoes: registrarCorrecao(base, registro, autor, relogio.agora()),
  }
  const alterada = { ...base, recebimentos: base.recebimentos.map((item) => (item.id === registro.id ? nova : item)) }
  const negativo = estoqueDaObra(alterada, registro.obraId).negativo
  if (negativo) return { ok: false, erro: `O ${negativo} desta entrega já foi usado em saídas do estoque, e essa correção deixaria o saldo negativo. Peça ao administrador para excluir as saídas antes.` }
  return { ok: true, id: registro.id, base: alterada }
}

function novoAnexo(arquivo: ArquivoRevisao, autor: { id: string; nome: string }, relogio: Relogio): AnexoRecebimento {
  return { ...arquivo, id: relogio.novoId(), criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome }
}

/** Acrescenta fotos ou PDFs a uma entrega já registrada (a nota chegou depois, ou faltou uma página). */
export function anexarAoRecebimento(base: BaseDados, autorId: string, recebimentoId: string, arquivos: ArquivoRevisao[], relogio: Relogio): Resultado {
  const registro = base.recebimentos.find((item) => item.id === recebimentoId)
  if (!registro || registro.tipo !== 'entrega') return { ok: false, erro: 'Recebimento não encontrado.' }
  const autor = atorQueRecebe(base, autorId, registro.obraId)
  if (!autor) return { ok: false, erro: SEM_PERMISSAO_RECEBER }
  if (arquivos.length === 0) return { ok: false, erro: 'Escolha a foto ou o PDF do documento.' }
  const novos = arquivos.map((arquivo) => novoAnexo(arquivo, autor, relogio))
  return { ok: true, id: registro.id, base: { ...base, recebimentos: base.recebimentos.map((item) => (item.id === registro.id ? { ...item, anexos: [...item.anexos, ...novos] } : item)) } }
}

/** Tira um anexo (enviado por engano ou ilegível). Só o administrador: o documento é a prova da compra. */
export function removerAnexoRecebimento(base: BaseDados, autorId: string, recebimentoId: string, anexoId: string): Resultado {
  const registro = base.recebimentos.find((item) => item.id === recebimentoId)
  if (!registro) return { ok: false, erro: 'Recebimento não encontrado.' }
  if (!podeDesfazerRecebimento(base, autorId, registro.obraId)) return { ok: false, erro: SO_QUEM_APROVA_REMOVE_ANEXO }
  if (!registro.anexos.some((item) => item.id === anexoId)) return { ok: false, erro: 'Anexo não encontrado.' }
  return { ok: true, base: { ...base, recebimentos: base.recebimentos.map((item) => (item.id === registro.id ? { ...item, anexos: item.anexos.filter((anexo) => anexo.id !== anexoId) } : item)) } }
}

/** Entregas sem nota ou pedido anexado, nas obras em que a pessoa pode lançar. É o que gera o alerta. */
export function entregasSemAnexo(base: BaseDados, usuarioId: string): RecebimentoCompra[] {
  return base.recebimentos
    .filter((item) => item.tipo === 'entrega' && item.anexos.length === 0 && podeReceber(base, usuarioId, item.obraId))
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))
}

/** Diferença entre o valor da nota e o que o pedido manda cobrar pelo que chegou (positiva: a nota veio a mais). Zero se não há valor de nota ou se bate. */
export function diferencaDaNota(registro: Pick<RecebimentoCompra, 'itens' | 'valorDocumento' | 'tipo'>): number {
  if (registro.tipo !== 'entrega' || !registro.valorDocumento) return 0
  const diferenca = arredondar(registro.valorDocumento - valorPeloPedidoDaEntrega(registro), 2)
  return Math.abs(diferenca) < 0.005 ? 0 : diferenca
}

/** Entregas com nota de valor diferente do pedido e ainda não conferidas, para quem aprova pedido (o administrador). */
export function entregasComDiferenca(base: BaseDados, usuarioId: string): RecebimentoCompra[] {
  return base.recebimentos
    .filter((item) => diferencaDaNota(item) !== 0 && !item.diferencaConferida && podeDesfazerRecebimento(base, usuarioId, item.obraId))
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))
}

/** Quem registrou a entrega (ou o administrador) pode acertar o valor da nota enquanto a diferença está aberta. */
export function podeCorrigirValorDaNota(base: BaseDados, usuarioId: string, registro: RecebimentoCompra): boolean {
  if (registro.tipo !== 'entrega' || diferencaDaNota(registro) === 0 || registro.diferencaConferida) return false
  if (podeDesfazerRecebimento(base, usuarioId, registro.obraId)) return true
  if (!podeReceber(base, usuarioId, registro.obraId)) return false
  return correcaoEmAberto(registro) || (registro.criadoPorId === usuarioId && !entregaTravada(base, registro))
}

/** Entregas com diferença aberta que o próprio usuário registrou, para ele conferir o valor que digitou. Quem aprova pedido já recebe o outro alerta. */
export function entregasParaConferirOValorDigitado(base: BaseDados, usuarioId: string): RecebimentoCompra[] {
  return base.recebimentos
    .filter((item) => item.criadoPorId === usuarioId && !item.correcaoPedida && diferencaDaNota(item) !== 0 && !item.diferencaConferida && podeReceber(base, usuarioId, item.obraId) && !podeDesfazerRecebimento(base, usuarioId, item.obraId))
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))
}

/** Pedidos de correção esperando o engenheiro da obra: quem vê os pedidos da obra e não é quem aprova. */
export function correcoesPedidasAoEngenheiro(base: BaseDados, usuarioId: string): RecebimentoCompra[] {
  return base.recebimentos
    .filter((item) => item.tipo === 'entrega' && correcaoEmAberto(item) && podeConsultarCompras(base, usuarioId, item.obraId) && !podeDesfazerRecebimento(base, usuarioId, item.obraId))
    .sort((a, b) => (a.correcaoPedida!.em).localeCompare(b.correcaoPedida!.em))
}

/** O administrador pede ao engenheiro que corrija a entrega, com um recado. Só um pedido aberto por vez; depois da resposta "não há erro", dá para pedir de novo. */
export function pedirCorrecaoDaEntrega(base: BaseDados, autorId: string, recebimentoId: string, recado: string, relogio: Relogio): Resultado {
  const registro = base.recebimentos.find((item) => item.id === recebimentoId)
  if (!registro || registro.tipo !== 'entrega') return { ok: false, erro: 'Recebimento não encontrado.' }
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!autor || !podeDesfazerRecebimento(base, autorId, registro.obraId)) return { ok: false, erro: 'Só quem aprova pedido pede a correção de uma entrega.' }
  if (registro.correcaoPedida && !registro.correcaoPedida.semErro) return { ok: false, erro: 'Já há um pedido de correção aguardando o engenheiro.' }
  const texto = recado.trim().replace(/\s+/g, ' ')
  if (!texto) return { ok: false, erro: 'Escreva o que o engenheiro deve corrigir.', erros: { recado: 'Escreva o recado.' } }
  const novo: RecebimentoCompra = { ...registro, correcaoPedida: { em: relogio.agora(), porNome: autor.nome, recado: texto } }
  return { ok: true, id: registro.id, base: { ...base, recebimentos: base.recebimentos.map((item) => (item.id === registro.id ? novo : item)) } }
}

/** O administrador desiste do pedido de correção (inclusive depois da resposta "não há erro"). */
export function cancelarPedidoDeCorrecao(base: BaseDados, autorId: string, recebimentoId: string): Resultado {
  const registro = base.recebimentos.find((item) => item.id === recebimentoId)
  if (!registro || !registro.correcaoPedida) return { ok: false, erro: 'Não há pedido de correção nesta entrega.' }
  if (!base.usuarios.some((item) => item.id === autorId) || !podeDesfazerRecebimento(base, autorId, registro.obraId)) return { ok: false, erro: 'Só quem aprova pedido cancela o pedido de correção.' }
  const { correcaoPedida: _pedido, ...resto } = registro
  return { ok: true, id: registro.id, base: { ...base, recebimentos: base.recebimentos.map((item) => (item.id === registro.id ? resto : item)) } }
}

/** O engenheiro responde ao administrador que não há erro na entrega. O pedido sai do alerta dele e volta para a decisão do administrador. */
export function responderQueNaoHaErro(base: BaseDados, autorId: string, recebimentoId: string, texto: string, relogio: Relogio): Resultado {
  const registro = base.recebimentos.find((item) => item.id === recebimentoId)
  if (!registro || !registro.correcaoPedida || registro.correcaoPedida.semErro) return { ok: false, erro: 'Não há pedido de correção em aberto nesta entrega.' }
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!autor || !podeReceber(base, autorId, registro.obraId)) return { ok: false, erro: SEM_PERMISSAO_RECEBER }
  const explicacao = texto.trim().replace(/\s+/g, ' ')
  if (!explicacao) return { ok: false, erro: 'Explique por que está certo.', erros: { resposta: 'Escreva a explicação.' } }
  const novo: RecebimentoCompra = { ...registro, correcaoPedida: { ...registro.correcaoPedida, semErro: { em: relogio.agora(), porNome: autor.nome, texto: explicacao } } }
  return { ok: true, id: registro.id, base: { ...base, recebimentos: base.recebimentos.map((item) => (item.id === registro.id ? novo : item)) } }
}

/** Acerta só o valor da nota (ou o tira), sem mexer em quantidades nem no estoque. Vale enquanto a diferença está aberta. */
export function corrigirValorDaNota(base: BaseDados, autorId: string, recebimentoId: string, valor: number | null, relogio: Relogio): Resultado {
  const registro = base.recebimentos.find((item) => item.id === recebimentoId)
  if (!registro || registro.tipo !== 'entrega') return { ok: false, erro: 'Recebimento não encontrado.' }
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!autor || !podeCorrigirValorDaNota(base, autorId, registro)) return { ok: false, erro: 'O valor da nota só pode ser acertado por quem registrou a entrega, ou pelo administrador, enquanto há diferença a conferir.' }
  if (valor != null && !(Number.isFinite(valor) && valor >= 0)) return { ok: false, erro: 'Valor da nota inválido.', erros: { valorDocumento: 'Valor inválido.' } }
  const { valorDocumento: _antigo, correcaoPedida: _pedido, ...resto } = registro
  const novo: RecebimentoCompra = { ...resto, ...(valor && valor > 0 ? { valorDocumento: arredondar(valor, 2) } : {}), corrigidoEm: relogio.agora(), corrigidoPorNome: autor.nome, correcoes: registrarCorrecao(base, registro, autor, relogio.agora()) }
  return { ok: true, id: registro.id, base: { ...base, recebimentos: base.recebimentos.map((item) => (item.id === registro.id ? novo : item)) } }
}

/** O administrador confere a diferença e aceita: o alerta some. Se a entrega for corrigida, a conferência volta a ser pedida. */
export function conferirDiferencaDaNota(base: BaseDados, autorId: string, recebimentoId: string, relogio: Relogio): Resultado {
  const registro = base.recebimentos.find((item) => item.id === recebimentoId)
  if (!registro || registro.tipo !== 'entrega') return { ok: false, erro: 'Recebimento não encontrado.' }
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!autor || !podeDesfazerRecebimento(base, autorId, registro.obraId)) return { ok: false, erro: 'Só quem aprova pedido confere a diferença da nota.' }
  if (diferencaDaNota(registro) === 0) return { ok: false, erro: 'Esta nota não tem diferença com o pedido.' }
  const novo: RecebimentoCompra = { ...registro, diferencaConferida: { em: relogio.agora(), porNome: autor.nome } }
  return { ok: true, id: registro.id, base: { ...base, recebimentos: base.recebimentos.map((item) => (item.id === registro.id ? novo : item)) } }
}

/** Fecha o pedido com o que chegou. O que faltava não será mais esperado. */
export function encerrarPedido(base: BaseDados, autorId: string, obraId: string, numero: number, relogio: Relogio): Resultado {
  const autor = atorQueRecebe(base, autorId, obraId)
  if (!autor) return { ok: false, erro: SEM_PERMISSAO_RECEBER }
  const pedido = vigenteDoPedido(base, obraId, numero)
  if (!pedido) return { ok: false, erro: 'Só dá para encerrar um pedido já aprovado.' }
  const { estado } = situacaoDoRecebimento(base, pedido)
  if (estado === 'encerrado') return { ok: false, erro: `${tituloDoPedido(numero)} já está encerrado.` }
  if (estado === 'fechado') return { ok: false, erro: `${tituloDoPedido(numero)} já foi recebido por inteiro.` }
  const registro: RecebimentoCompra = {
    id: relogio.novoId(), obraId, numeroPedido: numero, tipo: 'encerramento', documento: null, numeroDocumento: '',
    data: relogio.agora().slice(0, 10), itens: [], observacao: '', anexos: [], criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome,
  }
  return { ok: true, id: registro.id, base: { ...base, recebimentos: [...base.recebimentos, registro] } }
}

/** Exclui uma entrega registrada por engano, ou o encerramento (o pedido volta a esperar o que falta). Só o administrador. */
export function excluirRecebimento(base: BaseDados, autorId: string, recebimentoId: string): Resultado {
  const registro = base.recebimentos.find((item) => item.id === recebimentoId)
  if (!registro) return { ok: false, erro: 'Recebimento não encontrado.' }
  if (!podeDesfazerRecebimento(base, autorId, registro.obraId)) return { ok: false, erro: SO_QUEM_APROVA_DESFAZ_RECEBIMENTO }
  const usado = materialQueFicariaNegativo(base, registro.obraId, recebimentoId)
  if (usado) return { ok: false, erro: `O ${usado} desta entrega já foi usado em saídas do estoque. Exclua as saídas antes.` }
  return { ok: true, base: { ...base, recebimentos: base.recebimentos.filter((item) => item.id !== recebimentoId) } }
}
