import { tituloDoOrcamento, orcamentosDevolvidos, orcamentosParaAprovar } from '@/domain/orcamento'
import { nomeDaPessoa, pedidosDevolvidos, pedidosParaAprovar, tituloDoPedido } from '@/domain/pedidos'
import { alteracoesNaoVistas } from '@/domain/alteracoesParceiro'
import { parcelasDeCompraEmAtencao } from '@/domain/condicoesPagamento'
import { contratosServicoSemAnexo, nomeDoContratadoServico, parcelasDeServicoEmAtencao } from '@/domain/equipeTecnica'
import { contasEmAtencao, despesasSemComprovante, reembolsosPendentes } from '@/domain/despesas'
import { avisosDeContratoNaoVistos, contratosComPrazoProximo, pagamentosSemComprovante, parcelasEmAtencao, contratosDevolvidos, contratosParaAprovar, contratosSemAnexo, textoDoPrazo, tituloDoContrato } from '@/domain/empreitadas'
import { entregasSemAnexo } from '@/domain/recebimentos'
import type { BaseDados } from '@/domain/tipos'

export type AvisoNovo = { chave: string; titulo: string; corpo: string }

/** O que pede a atenção desta pessoa agora em orçamentos: o que espera a decisão dela e o que voltou para ela corrigir. */
export function avisosDeOrcamento(base: BaseDados, usuarioId: string, hoje: string = new Date().toISOString().slice(0, 10)): AvisoNovo[] {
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
    ...contratosParaAprovar(base, usuarioId).map((item) => ({
      chave: `contrato-aprovar-${item.id}-${item.atualizadoEm}`,
      titulo: 'Contrato de empreitada para aprovar',
      corpo: [nomeDaObra(item.obraId), tituloDoContrato(item.numero), item.atividade, item.criadoPorNome ? `enviado por ${item.criadoPorNome}` : ''].filter(Boolean).join(' · '),
    })),
    ...contratosDevolvidos(base, usuarioId).map((item) => ({
      chave: `contrato-devolvido-${item.id}-${item.decididoEm ?? ''}`,
      titulo: 'Contrato de empreitada devolvido',
      corpo: [nomeDaObra(item.obraId), tituloDoContrato(item.numero), item.motivoDevolucao ?? ''].filter(Boolean).join(' · '),
    })),
    ...contratosComPrazoProximo(base, usuarioId, hoje).map(({ contrato, dias }) => ({
      chave: `contrato-prazo-${contrato.id}-${contrato.dataFim}-${dias < 0 ? 'vencido' : 'proximo'}`,
      titulo: `Empreitada ${textoDoPrazo(dias)}`,
      corpo: [nomeDaObra(contrato.obraId), tituloDoContrato(contrato.numero), contrato.atividade].filter(Boolean).join(' · '),
    })),
    ...parcelasEmAtencao(base, usuarioId, hoje).map((item) => ({
      chave: `parcela-${item.contrato.id}-${item.parcela.id}-${item.parcela.data}-${item.dias < 0 ? 'atrasada' : 'proxima'}`,
      titulo: item.dias < 0 ? 'Parcela de empreitada atrasada' : 'Parcela de empreitada perto do vencimento',
      corpo: [nomeDaObra(item.contrato.obraId), tituloDoContrato(item.contrato.numero), item.parcela.rotulo, item.contrato.atividade].filter(Boolean).join(' · '),
    })),
    ...avisosDeContratoNaoVistos(base, usuarioId).map(({ contrato, aviso }) => ({
      chave: `contrato-aviso-${aviso.id}`,
      titulo: aviso.tipo === 'conclusao' ? 'Empreitada concluída' : aviso.tipo === 'cronograma' ? 'Cronograma de pagamento alterado' : 'Prazo da empreitada alterado',
      corpo: [nomeDaObra(contrato.obraId), tituloDoContrato(contrato.numero), `${aviso.porNome}: ${aviso.texto}`].filter(Boolean).join(' · '),
    })),
    ...pagamentosSemComprovante(base, usuarioId).map((item) => ({
      chave: `pagamento-sem-comprovante-${item.id}`,
      titulo: 'Pagamento sem comprovante',
      corpo: [nomeDaObra(item.obraId), base.contratosEmpreitada.find((contrato) => contrato.id === item.contratoId)?.atividade ?? ''].filter(Boolean).join(' · '),
    })),
    ...contasEmAtencao(base, usuarioId, hoje).map(({ despesa, dias }) => ({
      chave: `conta-a-pagar-${despesa.id}-${despesa.vencimento}-${dias < 0 ? 'vencida' : dias === 0 ? 'hoje' : 'proxima'}`,
      titulo: dias < 0 ? 'Conta vencida' : dias === 0 ? 'Conta vence hoje' : 'Conta perto do vencimento',
      corpo: [despesa.obraId ? nomeDaObra(despesa.obraId) : 'Empresa', despesa.descricao].filter(Boolean).join(' · '),
    })),
    ...parcelasDeServicoEmAtencao(base, usuarioId, hoje).map((item) => ({
      chave: `servico-parcela-${item.contrato.id}-${item.parcela.id}-${item.parcela.data}-${item.dias < 0 ? 'atrasada' : 'proxima'}`,
      titulo: item.dias < 0 ? 'Parcela da equipe técnica atrasada' : 'Parcela da equipe técnica perto do vencimento',
      corpo: [nomeDaObra(item.contrato.obraId), nomeDoContratadoServico(base, item.contrato), item.parcela.rotulo].filter(Boolean).join(' · '),
    })),
    ...parcelasDeCompraEmAtencao(base, usuarioId, hoje).map((item) => ({
      chave: `compra-parcela-${item.plano.id}-${item.parcela.id}-${item.parcela.data}-${item.situacao === 'atrasada' ? 'atrasada' : 'proxima'}`,
      titulo: item.situacao === 'atrasada' ? 'Parcela de material atrasada' : 'Parcela de material a pagar',
      corpo: [nomeDaObra(item.plano.obraId), nomeDoFornecedor(item.pedido.fornecedorId), item.parcela.rotulo].filter(Boolean).join(' · '),
    })),
    ...contratosServicoSemAnexo(base, usuarioId).map((item) => ({
      chave: `servico-sem-contrato-${item.id}`,
      titulo: 'Contrato da equipe técnica sem o assinado',
      corpo: [nomeDaObra(item.obraId), nomeDoContratadoServico(base, item)].filter(Boolean).join(' · '),
    })),
    ...reembolsosPendentes(base, usuarioId).map((item) => ({
      chave: `reembolso-${item.id}`,
      titulo: 'Reembolso a fazer',
      corpo: [item.obraId ? nomeDaObra(item.obraId) : 'Empresa', item.pagoPorEngenheiro?.nome ?? '', item.descricao].filter(Boolean).join(' · '),
    })),
    ...despesasSemComprovante(base, usuarioId).map((item) => ({
      chave: `despesa-sem-comprovante-${item.id}`,
      titulo: 'Despesa sem comprovante',
      corpo: [item.obraId ? nomeDaObra(item.obraId) : 'Empresa', item.descricao].filter(Boolean).join(' · '),
    })),
    ...alteracoesNaoVistas(base, usuarioId).map((item) => ({
      chave: `parceiro-modificado-${item.id}`,
      titulo: 'Parceiro modificado',
      corpo: [item.pessoaNome, `${item.porNome} alterou: ${item.mudancas.join('; ')}`].join(' · '),
    })),
    ...contratosSemAnexo(base, usuarioId).map((item) => ({
      chave: `contrato-sem-anexo-${item.id}`,
      titulo: 'Anexe o contrato assinado',
      corpo: [nomeDaObra(item.obraId), tituloDoContrato(item.numero), item.atividade].filter(Boolean).join(' · '),
    })),
  ]
}

/** Dos avisos de agora, quais ainda não foram mostrados. Sem histórico, nada é novo: evita uma enxurrada na primeira abertura. */
export function avisosNovos(atuais: AvisoNovo[], jaMostrados: string[] | null): AvisoNovo[] {
  if (jaMostrados === null) return []
  return atuais.filter((aviso) => !jaMostrados.includes(aviso.chave))
}
