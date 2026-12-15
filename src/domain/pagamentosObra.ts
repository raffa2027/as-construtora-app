import { ROTULO_FUNCAO } from '@/domain/equipeTecnica'
import { planoDoPedido } from '@/domain/condicoesPagamento'
import { ROTULO_TIPO_PAGAMENTO } from '@/domain/pagamentosCompra'
import { gruposDePedidos, nomeDaPessoa, tituloDoPedido } from '@/domain/pedidos'
import type { AnexoRecebimento, BaseDados } from '@/domain/tipos'

export type TipoDePagamento = 'mao_de_obra' | 'material' | 'equipe'

export const ROTULO_TIPO_DE_PAGAMENTO: Record<TipoDePagamento, string> = { mao_de_obra: 'Empreitada', material: 'Material', equipe: 'Equipe técnica' }

/** Um pagamento da obra, para a tela de consulta: empreitada, material (pedido de compra) ou equipe técnica (só para o administrador). */
export type LinhaDePagamento = {
  id: string
  tipo: TipoDePagamento
  /** Tela onde o pagamento é aberto, e a pasta da tela que mostra os comprovantes dele. */
  rota: string
  rotaAnexo: string
  contratoId: string
  etapaId: string
  etapa: string
  /** Para quem foi pago. */
  para: string
  atividade: string
  /** "Sinal", "Parcela 2" ou "Pagamento avulso". */
  parcela: string
  data: string
  valor: number
  anexos: AnexoRecebimento[]
}

export function pagamentosDaObra(base: BaseDados, obraId: string, incluirEquipe = false): LinhaDePagamento[] {
  const linhas: LinhaDePagamento[] = []
  for (const pagamento of base.pagamentosEmpreitada.filter((item) => item.obraId === obraId)) {
    const contrato = base.contratosEmpreitada.find((item) => item.id === pagamento.contratoId)
    if (!contrato) continue
    const pessoa = base.pessoas.find((item) => item.id === contrato.empreiteiroId)
    linhas.push({
      id: pagamento.id, tipo: 'mao_de_obra', rota: `/andamento/${obraId}/mao-de-obra/contrato/${contrato.id}`, rotaAnexo: `/andamento/${obraId}/mao-de-obra/anexo`, contratoId: contrato.id, etapaId: pagamento.etapaId, etapa: base.etapas.find((item) => item.id === pagamento.etapaId)?.nome ?? '',
      para: pessoa ? nomeDaPessoa(pessoa) : '', atividade: contrato.atividade, parcela: contrato.parcelas.find((item) => item.id === pagamento.parcelaId)?.rotulo ?? 'Pagamento avulso',
      data: pagamento.data, valor: pagamento.valor, anexos: pagamento.anexos,
    })
  }
  // Material: os pagamentos feitos aos fornecedores, por pedido.
  for (const pagamento of base.pagamentosCompra.filter((item) => item.obraId === obraId)) {
    const pedido = gruposDePedidos(base, obraId).find((grupo) => grupo.numero === pagamento.numeroPedido)?.vigente ?? null
    const fornecedor = base.pessoas.find((item) => item.id === pedido?.fornecedorId)
    linhas.push({
      id: pagamento.id, tipo: 'material', rota: pedido ? `/andamento/${obraId}/compras/${pedido.id}` : `/andamento/${obraId}/compras`, rotaAnexo: `/andamento/${obraId}/compras/pagamento`, contratoId: '', etapaId: '', etapa: '',
      para: fornecedor ? nomeDaPessoa(fornecedor) : '', atividade: tituloDoPedido(pagamento.numeroPedido), parcela: planoDoPedido(base, obraId, pagamento.numeroPedido)?.parcelas.find((item) => item.id === pagamento.parcelaId)?.rotulo ?? ROTULO_TIPO_PAGAMENTO[pagamento.tipo], data: pagamento.data, valor: pagamento.valor, anexos: pagamento.anexos,
    })
  }
  // Equipe técnica: pagamentos e gratificações. Só o administrador recebe esta parte.
  if (incluirEquipe) {
    for (const contrato of base.contratosServico.filter((item) => item.obraId === obraId)) {
      const pessoa = base.pessoas.find((item) => item.id === contrato.pessoaId)
      const base_ = { tipo: 'equipe' as const, rota: `/andamento/${obraId}/equipe/${contrato.id}`, rotaAnexo: `/andamento/${obraId}/equipe/anexo`, contratoId: contrato.id, etapaId: '', etapa: '', para: pessoa ? nomeDaPessoa(pessoa) : '', atividade: ROTULO_FUNCAO[contrato.funcao] }
      for (const pagamento of contrato.pagamentos) {
        linhas.push({ ...base_, id: pagamento.id, parcela: contrato.parcelas.find((item) => item.id === pagamento.parcelaId)?.rotulo ?? 'Pagamento avulso', data: pagamento.data, valor: pagamento.valor, anexos: pagamento.anexos })
      }
      for (const gratificacao of contrato.gratificacoes) {
        linhas.push({ ...base_, id: gratificacao.id, parcela: 'Gratificação', data: gratificacao.data, valor: gratificacao.valor, anexos: gratificacao.anexos })
      }
    }
  }
  return linhas.sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id))
}

export type FiltroDePagamentos = { comprovante: 'todos' | 'com' | 'sem'; /** Vazio: todos os tipos. */ tipo?: TipoDePagamento | ''; busca: string; etapaId: string; de: string; ate: string }

const semAcento = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')

export function filtrarPagamentos(linhas: LinhaDePagamento[], filtro: FiltroDePagamentos): LinhaDePagamento[] {
  const palavras = semAcento(filtro.busca).split(/\s+/).filter(Boolean)
  return linhas.filter((linha) => {
    if (filtro.comprovante === 'com' && linha.anexos.length === 0) return false
    if (filtro.comprovante === 'sem' && linha.anexos.length > 0) return false
    if (filtro.tipo && linha.tipo !== filtro.tipo) return false
    if (filtro.etapaId && linha.etapaId !== filtro.etapaId) return false
    if (filtro.de && linha.data < filtro.de) return false
    if (filtro.ate && linha.data > filtro.ate) return false
    const texto = semAcento([linha.para, linha.atividade, linha.parcela, linha.etapa, ROTULO_TIPO_DE_PAGAMENTO[linha.tipo]].join(' '))
    return palavras.every((palavra) => texto.includes(palavra))
  })
}
