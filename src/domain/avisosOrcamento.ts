import { tituloDoOrcamento, orcamentosDevolvidos, orcamentosParaAprovar } from '@/domain/orcamento'
import { nomeDaPessoa, pedidosDevolvidos, pedidosParaAprovar, tituloDoPedido } from '@/domain/pedidos'
import { entregasSemAnexo } from '@/domain/recebimentos'
import type { BaseDados } from '@/domain/tipos'

export type AvisoNovo = { chave: string; titulo: string; corpo: string }

/** O que pede a atenção desta pessoa agora em orçamentos: o que espera a decisão dela e o que voltou para ela corrigir. */
export function avisosDeOrcamento(base: BaseDados, usuarioId: string): AvisoNovo[] {
  const nomeDaEtapa = (etapaId: string) => base.etapas.find((item) => item.id === etapaId)?.nome ?? 'etapa'
  const nomeDoFornecedor = (id: string | null) => {
    const pessoa = base.pessoas.find((item) => item.id === id)
    return pessoa ? nomeDaPessoa(pessoa) : ''
  }
  const nomeDaObra = (obraId: string) => base.obras.find((item) => item.id === obraId)?.nome ?? ''
  return [
    ...orcamentosParaAprovar(base, usuarioId).map((item) => ({
      chave: `aprovar-${item.id}-${item.enviadoEm ?? ''}`,
      titulo: 'Orçamento para aprovar',
      corpo: [nomeDaObra(item.obraId), nomeDaEtapa(item.etapaId), tituloDoOrcamento(item.numero), item.enviadoPorNome ? `enviado por ${item.enviadoPorNome}` : ''].filter(Boolean).join(' · '),
    })),
    ...orcamentosDevolvidos(base, usuarioId).map((item) => ({
      chave: `devolvido-${item.id}-${item.decididoEm ?? ''}`,
      titulo: 'Orçamento devolvido',
      corpo: [nomeDaObra(item.obraId), nomeDaEtapa(item.etapaId), item.motivoDevolucao ?? ''].filter(Boolean).join(' · '),
    })),
    ...pedidosParaAprovar(base, usuarioId).map((item) => ({
      chave: `pedido-aprovar-${item.id}-${item.enviadoEm ?? ''}`,
      titulo: 'Pedido de compra para aprovar',
      corpo: [nomeDaObra(item.obraId), tituloDoPedido(item.numero), nomeDoFornecedor(item.fornecedorId), item.enviadoPorNome ? `enviado por ${item.enviadoPorNome}` : ''].filter(Boolean).join(' · '),
    })),
    ...pedidosDevolvidos(base, usuarioId).map((item) => ({
      chave: `pedido-devolvido-${item.id}-${item.decididoEm ?? ''}`,
      titulo: 'Pedido de compra devolvido',
      corpo: [nomeDaObra(item.obraId), tituloDoPedido(item.numero), item.motivoDevolucao ?? ''].filter(Boolean).join(' · '),
    })),
    ...entregasSemAnexo(base, usuarioId).map((item) => ({
      chave: `recebimento-sem-anexo-${item.id}`,
      titulo: 'Anexe o documento do recebimento',
      corpo: [nomeDaObra(item.obraId), tituloDoPedido(item.numeroPedido), `documento ${item.numeroDocumento}`].filter(Boolean).join(' · '),
    })),
  ]
}

/** Dos avisos de agora, quais ainda não foram mostrados. Sem histórico, nada é novo: evita uma enxurrada na primeira abertura. */
export function avisosNovos(atuais: AvisoNovo[], jaMostrados: string[] | null): AvisoNovo[] {
  if (jaMostrados === null) return []
  return atuais.filter((aviso) => !jaMostrados.includes(aviso.chave))
}
