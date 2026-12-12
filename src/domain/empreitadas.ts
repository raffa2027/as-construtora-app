import { resumoDaObra } from '@/domain/orcamento'
import { nomeDaPessoa, podeAprovarPedido, podeVerPedido } from '@/domain/pedidos'
import { dataValida } from '@/domain/recebimentos'
import type { Resultado } from '@/domain/operacoes'
import type { BaseDados, Etapa, PagamentoEmpreitada, Relogio } from '@/domain/tipos'

/**
 * Pagamentos das empreitadas de mão de obra. A empreitada nasce no orçamento aprovado (atividade, valor e empreiteiro);
 * aqui o administrador registra o que já foi pago, e o app mostra quanto falta. É registro do que foi feito fora do app.
 */

export const SO_ADMIN_PAGA_EMPREITADA = 'Só o administrador registra ou exclui pagamento de empreitada.'

export const podeVerPagamentos = podeVerPedido
export const podePagarEmpreitada = podeAprovarPedido

function arredondar(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100
}

export type LinhaDeEmpreitada = {
  etapa: Etapa
  empreitadaId: string
  atividade: string
  empreiteiro: string
  orcado: number
  pago: number
  /** Orçado menos pago: negativo quer dizer que pagou mais do que o orçado. */
  falta: number
  pagamentos: PagamentoEmpreitada[]
}

/** As empreitadas dos orçamentos aprovados da obra, com o que já foi pago a cada uma. */
export function empreitadasDaObra(base: BaseDados, obraId: string): LinhaDeEmpreitada[] {
  const linhas: LinhaDeEmpreitada[] = []
  for (const resumo of resumoDaObra(base, obraId).etapas) {
    for (const grupo of resumo.grupos) {
      for (const empreitada of grupo.vigente?.empreitadas ?? []) {
        const pagamentos = base.pagamentosEmpreitada
          .filter((item) => item.obraId === obraId && item.empreitadaId === empreitada.id)
          .sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm))
        const pago = arredondar(pagamentos.reduce((soma, item) => soma + item.valor, 0))
        const pessoa = base.pessoas.find((item) => item.id === empreitada.empreiteiroId)
        const orcado = arredondar(Math.max(0, empreitada.valor))
        linhas.push({
          etapa: resumo.etapa, empreitadaId: empreitada.id, atividade: empreitada.atividade, empreiteiro: pessoa ? nomeDaPessoa(pessoa) : '',
          orcado, pago, falta: arredondar(orcado - pago), pagamentos,
        })
      }
    }
  }
  return linhas
}

export type EntradaPagamento = { empreitadaId: string; data: string; valor: number; observacao: string }

export function registrarPagamentoEmpreitada(base: BaseDados, autorId: string, obraId: string, entrada: EntradaPagamento, relogio: Relogio): Resultado {
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!autor || !podePagarEmpreitada(base, autorId, obraId)) return { ok: false, erro: SO_ADMIN_PAGA_EMPREITADA }
  const alvo = empreitadasDaObra(base, obraId).find((item) => item.empreitadaId === entrada.empreitadaId)
  if (!alvo) return { ok: false, erro: 'Esta empreitada não está em um orçamento aprovado da obra.' }
  if (!Number.isFinite(entrada.valor) || !(entrada.valor > 0)) return { ok: false, erro: 'Informe o valor pago.', erros: { valor: 'Informe o valor.' } }
  if (!dataValida(entrada.data)) return { ok: false, erro: 'Informe a data do pagamento.', erros: { data: 'Informe a data.' } }
  const pagamento: PagamentoEmpreitada = {
    id: relogio.novoId(), obraId, etapaId: alvo.etapa.id, empreitadaId: entrada.empreitadaId, data: entrada.data, valor: arredondar(entrada.valor),
    observacao: entrada.observacao.trim(), criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome,
  }
  return { ok: true, id: pagamento.id, base: { ...base, pagamentosEmpreitada: [...base.pagamentosEmpreitada, pagamento] } }
}

export function excluirPagamentoEmpreitada(base: BaseDados, autorId: string, pagamentoId: string): Resultado {
  const pagamento = base.pagamentosEmpreitada.find((item) => item.id === pagamentoId)
  if (!pagamento) return { ok: false, erro: 'Pagamento não encontrado.' }
  if (!base.usuarios.some((u) => u.id === autorId) || !podePagarEmpreitada(base, autorId, pagamento.obraId)) return { ok: false, erro: SO_ADMIN_PAGA_EMPREITADA }
  return { ok: true, base: { ...base, pagamentosEmpreitada: base.pagamentosEmpreitada.filter((item) => item.id !== pagamentoId) } }
}
