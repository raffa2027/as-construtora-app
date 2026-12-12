import { resumoDaObra } from '@/domain/orcamento'
import type { Resultado } from '@/domain/operacoes'
import { nomeDaPessoa, podeAprovarPedido, podeEditarPedido, podeVerPedido } from '@/domain/pedidos'
import { dataValida } from '@/domain/recebimentos'
import type { AnexoRecebimento, ArquivoRevisao, BaseDados, ContratoEmpreitada, Etapa, PagamentoEmpreitada, Relogio, SituacaoContrato } from '@/domain/tipos'

/**
 * Mão de obra por contrato. O orçamento só prevê (valor da empreitada orçada). O que vale é o contrato: o engenheiro propõe,
 * o administrador aprova, e o contrato assinado vai em anexo. Os pagamentos pertencem ao contrato e só o administrador registra.
 * É registro do que foi feito fora do app.
 */

export const SO_ADMIN_PAGA_EMPREITADA = 'Só o administrador registra ou exclui pagamento de empreitada.'
export const SEM_PERMISSAO_CONTRATO = 'Você não tem permissão para lançar contratos de empreitada nesta obra.'
export const SO_ADMIN_APROVA_CONTRATO = 'Só o administrador aprova ou devolve um contrato de empreitada.'
export const SO_ADMIN_REMOVE_ANEXO_CONTRATO = 'Só o administrador remove um anexo do contrato.'

export const ROTULO_SITUACAO_CONTRATO: Record<SituacaoContrato, string> = { aguardando: 'Aguardando aprovação', aprovado: 'Aprovado', devolvido: 'Devolvido' }

export const podeVerContratos = podeVerPedido
export const podeProporContrato = podeEditarPedido
export const podeAprovarContrato = podeAprovarPedido
export const podePagarEmpreitada = podeAprovarPedido

export function tituloDoContrato(numero: number): string {
  return `Contrato ${numero}`
}

function arredondar(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100
}

function ator(base: BaseDados, usuarioId: string) {
  return base.usuarios.find((item) => item.id === usuarioId) ?? null
}

// ---------------------------------------------------------------- leitura

export type EmpreitadaOrcada = { etapa: Etapa; empreitadaId: string; atividade: string; valor: number; empreiteiroId: string | null }

/** As empreitadas dos orçamentos aprovados: só a previsão, usada como referência do orçado. */
export function empreitadasOrcadas(base: BaseDados, obraId: string): EmpreitadaOrcada[] {
  const linhas: EmpreitadaOrcada[] = []
  for (const resumo of resumoDaObra(base, obraId).etapas) {
    for (const grupo of resumo.grupos) {
      for (const empreitada of grupo.vigente?.empreitadas ?? []) {
        linhas.push({ etapa: resumo.etapa, empreitadaId: empreitada.id, atividade: empreitada.atividade, valor: arredondar(Math.max(0, empreitada.valor)), empreiteiroId: empreitada.empreiteiroId })
      }
    }
  }
  return linhas
}

export type LinhaDeContrato = {
  contrato: ContratoEmpreitada
  etapa: Etapa
  empreiteiro: string
  /** Quanto foi pago. */
  pago: number
  /** Contratado menos pago: negativo quer dizer que pagou mais do que o contrato. */
  falta: number
  pagamentos: PagamentoEmpreitada[]
}

export function contratosDaObra(base: BaseDados, obraId: string): LinhaDeContrato[] {
  const etapas = base.etapas.filter((item) => item.obraId === obraId)
  const linhas: LinhaDeContrato[] = []
  for (const contrato of base.contratosEmpreitada.filter((item) => item.obraId === obraId)) {
    const etapa = etapas.find((item) => item.id === contrato.etapaId)
    if (!etapa) continue
    const pagamentos = base.pagamentosEmpreitada
      .filter((item) => item.obraId === obraId && item.contratoId === contrato.id)
      .sort((a, b) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm))
    const pago = arredondar(pagamentos.reduce((soma, item) => soma + item.valor, 0))
    const pessoa = base.pessoas.find((item) => item.id === contrato.empreiteiroId)
    linhas.push({ contrato, etapa, empreiteiro: pessoa ? nomeDaPessoa(pessoa) : '', pago, falta: arredondar(contrato.valor - pago), pagamentos })
  }
  return linhas.sort((a, b) => a.etapa.ordem - b.etapa.ordem || a.contrato.numero - b.contrato.numero)
}

export type MaoDeObraDaEtapa = { etapa: Etapa; orcado: number; contratado: number; pago: number; contratos: LinhaDeContrato[] }

/** Por etapa: o orçado (previsão), o contratado (só contrato aprovado) e o pago. */
export function maoDeObraDaObra(base: BaseDados, obraId: string): { etapas: MaoDeObraDaEtapa[]; orcado: number; contratado: number; pago: number } {
  const orcadas = empreitadasOrcadas(base, obraId)
  const contratos = contratosDaObra(base, obraId)
  const etapas = base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem).map((etapa): MaoDeObraDaEtapa => {
    const dela = contratos.filter((linha) => linha.etapa.id === etapa.id)
    return {
      etapa,
      orcado: arredondar(orcadas.filter((item) => item.etapa.id === etapa.id).reduce((soma, item) => soma + item.valor, 0)),
      contratado: arredondar(dela.filter((linha) => linha.contrato.situacao === 'aprovado').reduce((soma, linha) => soma + linha.contrato.valor, 0)),
      pago: arredondar(dela.reduce((soma, linha) => soma + linha.pago, 0)),
      contratos: dela,
    }
  })
  const somar = (campo: 'orcado' | 'contratado' | 'pago') => arredondar(etapas.reduce((soma, item) => soma + item[campo], 0))
  return { etapas, orcado: somar('orcado'), contratado: somar('contratado'), pago: somar('pago') }
}

/** Contratos que esperam a decisão do administrador, nas obras em que ele aprova. */
export function contratosParaAprovar(base: BaseDados, usuarioId: string): ContratoEmpreitada[] {
  return base.contratosEmpreitada.filter((item) => item.situacao === 'aguardando' && podeAprovarContrato(base, usuarioId, item.obraId)).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))
}

/** Contratos devolvidos a quem os propôs. */
export function contratosDevolvidos(base: BaseDados, usuarioId: string): ContratoEmpreitada[] {
  return base.contratosEmpreitada.filter((item) => item.situacao === 'devolvido' && item.criadoPorId === usuarioId && podeProporContrato(base, usuarioId, item.obraId))
}

/** Contratos aprovados sem o contrato assinado anexado, nas obras em que a pessoa pode lançar. É o que gera o alerta. */
export function contratosSemAnexo(base: BaseDados, usuarioId: string): ContratoEmpreitada[] {
  return base.contratosEmpreitada
    .filter((item) => item.situacao === 'aprovado' && item.anexos.length === 0 && podeProporContrato(base, usuarioId, item.obraId))
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))
}

// ---------------------------------------------------------------- contrato

export type EntradaContrato = {
  etapaId: string
  /** Atividade do banco de atividades. */
  atividadeId: string
  /** Detalhe livre do que foi contratado. */
  detalhe: string
  empreiteiroId: string
  valor: number
  data: string
  observacao: string
  orcamentoEmpreitadaId: string | null
  /** Só ao criar: o contrato assinado, já guardado no aparelho. */
  anexos?: ArquivoRevisao[]
}

function novoAnexo(arquivo: ArquivoRevisao, autor: { id: string; nome: string }, relogio: Relogio): AnexoRecebimento {
  return { ...arquivo, id: relogio.novoId(), criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome }
}

function conferir(base: BaseDados, obraId: string, entrada: EntradaContrato, atividadeAtual: string | null): Resultado | null {
  const erros: Record<string, string> = {}
  if (!base.etapas.some((item) => item.id === entrada.etapaId && item.obraId === obraId)) erros.etapa = 'Escolha a etapa do contrato.'
  const atividade = base.atividadesEmpreitada.find((item) => item.id === entrada.atividadeId)
  if (!atividade) erros.atividade = 'Escolha a atividade contratada.'
  else if (atividade.inativo && atividade.id !== atividadeAtual) erros.atividade = 'Esta atividade está inativa. Escolha outra.'
  const empreiteiro = base.pessoas.find((item) => item.id === entrada.empreiteiroId && item.papeis.includes('EMPREITEIRO'))
  if (!empreiteiro) erros.empreiteiro = 'Escolha o empreiteiro.'
  else if (atividade && !empreiteiro.atividadeIds?.includes(atividade.id)) {
    erros.empreiteiro = `${nomeDaPessoa(empreiteiro)} não executa ${atividade.nome}. Inclua a atividade no cadastro dele ou escolha outro empreiteiro.`
  }
  if (!Number.isFinite(entrada.valor) || !(entrada.valor > 0)) erros.valor = 'Informe o valor combinado.'
  if (!dataValida(entrada.data)) erros.data = 'Informe a data do contrato.'
  if (entrada.orcamentoEmpreitadaId && !empreitadasOrcadas(base, obraId).some((item) => item.empreitadaId === entrada.orcamentoEmpreitadaId && item.etapa.id === entrada.etapaId)) {
    erros.orcamentoEmpreitadaId = 'Esta empreitada não está no orçamento aprovado desta etapa.'
  }
  const primeiro = Object.values(erros)[0]
  return primeiro ? { ok: false, erro: primeiro, erros } : null
}

/**
 * Cria ou corrige um contrato. O engenheiro propõe: o contrato fica aguardando o administrador (e volta a aguardar se for corrigido
 * antes da aprovação). O administrador cria já aprovado e pode corrigir um contrato aprovado, desde que o valor não fique abaixo do que já foi pago.
 */
export function salvarContrato(base: BaseDados, autorId: string, obraId: string, contratoId: string | null, entrada: EntradaContrato, relogio: Relogio): Resultado {
  const autor = ator(base, autorId)
  const aprova = podeAprovarContrato(base, autorId, obraId)
  if (!autor || (!aprova && !podeProporContrato(base, autorId, obraId))) return { ok: false, erro: SEM_PERMISSAO_CONTRATO }
  const atual = contratoId ? base.contratosEmpreitada.find((item) => item.id === contratoId && item.obraId === obraId) : null
  const problema = conferir(base, obraId, entrada, atual?.atividadeId ?? null)
  if (problema) return problema
  const nomeDaAtividade = base.atividadesEmpreitada.find((item) => item.id === entrada.atividadeId)!.nome
  const agora = relogio.agora()
  const dados = {
    etapaId: entrada.etapaId, atividade: nomeDaAtividade, atividadeId: entrada.atividadeId, detalhe: entrada.detalhe.trim(), empreiteiroId: entrada.empreiteiroId, valor: arredondar(entrada.valor), data: entrada.data,
    observacao: entrada.observacao.trim(), orcamentoEmpreitadaId: entrada.orcamentoEmpreitadaId || null, atualizadoEm: agora,
  }
  if (!contratoId) {
    const numero = Math.max(0, ...base.contratosEmpreitada.filter((item) => item.obraId === obraId).map((item) => item.numero)) + 1
    const contrato: ContratoEmpreitada = {
      id: relogio.novoId(), obraId, numero, ...dados, anexos: (entrada.anexos ?? []).map((arquivo) => novoAnexo(arquivo, autor, relogio)),
      situacao: aprova ? 'aprovado' : 'aguardando', criadoEm: agora, criadoPorId: autor.id, criadoPorNome: autor.nome,
      decididoEm: aprova ? agora : null, decididoPorId: aprova ? autor.id : null, decididoPorNome: aprova ? autor.nome : null, motivoDevolucao: null,
    }
    return { ok: true, id: contrato.id, base: { ...base, contratosEmpreitada: [...base.contratosEmpreitada, contrato] } }
  }
  if (!atual) return { ok: false, erro: 'Contrato não encontrado.' }
  if (!aprova && atual.situacao === 'aprovado') return { ok: false, erro: 'Contrato já aprovado só pode ser corrigido pelo administrador.' }
  const pago = contratosDaObra(base, obraId).find((linha) => linha.contrato.id === atual.id)?.pago ?? 0
  if (dados.valor + 0.00001 < pago) return { ok: false, erro: `Já foram pagos ${pago.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}: o valor do contrato não pode ficar abaixo disso.`, erros: { valor: 'Abaixo do que já foi pago.' } }
  if (dados.etapaId !== atual.etapaId && pago > 0) return { ok: false, erro: 'Este contrato já tem pagamentos: não dá para mudar a etapa.', erros: { etapa: 'Já há pagamentos.' } }
  const novo: ContratoEmpreitada = aprova
    ? { ...atual, ...dados }
    : { ...atual, ...dados, situacao: 'aguardando', decididoEm: null, decididoPorId: null, decididoPorNome: null, motivoDevolucao: null }
  return { ok: true, id: novo.id, base: { ...base, contratosEmpreitada: base.contratosEmpreitada.map((item) => (item.id === novo.id ? novo : item)) } }
}

export function aprovarContrato(base: BaseDados, autorId: string, contratoId: string, relogio: Relogio): Resultado {
  const contrato = base.contratosEmpreitada.find((item) => item.id === contratoId)
  if (!contrato) return { ok: false, erro: 'Contrato não encontrado.' }
  const autor = ator(base, autorId)
  if (!autor || !podeAprovarContrato(base, autorId, contrato.obraId)) return { ok: false, erro: SO_ADMIN_APROVA_CONTRATO }
  if (contrato.situacao !== 'aguardando') return { ok: false, erro: 'Este contrato não está aguardando aprovação. Atualize a tela.' }
  const agora = relogio.agora()
  const novo: ContratoEmpreitada = { ...contrato, situacao: 'aprovado', decididoEm: agora, decididoPorId: autor.id, decididoPorNome: autor.nome, motivoDevolucao: null, atualizadoEm: agora }
  return { ok: true, id: contrato.id, base: { ...base, contratosEmpreitada: base.contratosEmpreitada.map((item) => (item.id === contrato.id ? novo : item)) } }
}

export function devolverContrato(base: BaseDados, autorId: string, contratoId: string, motivo: string, relogio: Relogio): Resultado {
  const contrato = base.contratosEmpreitada.find((item) => item.id === contratoId)
  if (!contrato) return { ok: false, erro: 'Contrato não encontrado.' }
  const autor = ator(base, autorId)
  if (!autor || !podeAprovarContrato(base, autorId, contrato.obraId)) return { ok: false, erro: SO_ADMIN_APROVA_CONTRATO }
  if (contrato.situacao !== 'aguardando') return { ok: false, erro: 'Este contrato não está aguardando aprovação. Atualize a tela.' }
  if (!motivo.trim()) return { ok: false, erro: 'Diga o motivo da devolução.', erros: { motivo: 'Informe o motivo.' } }
  const agora = relogio.agora()
  const novo: ContratoEmpreitada = { ...contrato, situacao: 'devolvido', decididoEm: agora, decididoPorId: autor.id, decididoPorNome: autor.nome, motivoDevolucao: motivo.trim(), atualizadoEm: agora }
  return { ok: true, id: contrato.id, base: { ...base, contratosEmpreitada: base.contratosEmpreitada.map((item) => (item.id === contrato.id ? novo : item)) } }
}

/** Só o administrador exclui, e só um contrato sem pagamentos. */
export function excluirContrato(base: BaseDados, autorId: string, contratoId: string): Resultado {
  const contrato = base.contratosEmpreitada.find((item) => item.id === contratoId)
  if (!contrato) return { ok: false, erro: 'Contrato não encontrado.' }
  if (!ator(base, autorId) || !podeAprovarContrato(base, autorId, contrato.obraId)) return { ok: false, erro: 'Só o administrador exclui um contrato.' }
  if (base.pagamentosEmpreitada.some((item) => item.contratoId === contratoId)) return { ok: false, erro: 'Este contrato já tem pagamentos. Exclua os pagamentos antes.' }
  return { ok: true, base: { ...base, contratosEmpreitada: base.contratosEmpreitada.filter((item) => item.id !== contratoId) } }
}

/** Acrescenta o contrato assinado (ou outra página) a um contrato já lançado. */
export function anexarAoContrato(base: BaseDados, autorId: string, contratoId: string, arquivos: ArquivoRevisao[], relogio: Relogio): Resultado {
  const contrato = base.contratosEmpreitada.find((item) => item.id === contratoId)
  if (!contrato) return { ok: false, erro: 'Contrato não encontrado.' }
  const autor = ator(base, autorId)
  if (!autor || !(podeProporContrato(base, autorId, contrato.obraId) || podeAprovarContrato(base, autorId, contrato.obraId))) return { ok: false, erro: SEM_PERMISSAO_CONTRATO }
  if (arquivos.length === 0) return { ok: false, erro: 'Escolha a foto ou o PDF do contrato.' }
  const novos = arquivos.map((arquivo) => novoAnexo(arquivo, autor, relogio))
  return { ok: true, id: contrato.id, base: { ...base, contratosEmpreitada: base.contratosEmpreitada.map((item) => (item.id === contrato.id ? { ...item, anexos: [...item.anexos, ...novos] } : item)) } }
}

export function removerAnexoContrato(base: BaseDados, autorId: string, contratoId: string, anexoId: string): Resultado {
  const contrato = base.contratosEmpreitada.find((item) => item.id === contratoId)
  if (!contrato) return { ok: false, erro: 'Contrato não encontrado.' }
  if (!ator(base, autorId) || !podeAprovarContrato(base, autorId, contrato.obraId)) return { ok: false, erro: SO_ADMIN_REMOVE_ANEXO_CONTRATO }
  if (!contrato.anexos.some((item) => item.id === anexoId)) return { ok: false, erro: 'Anexo não encontrado.' }
  return { ok: true, base: { ...base, contratosEmpreitada: base.contratosEmpreitada.map((item) => (item.id === contrato.id ? { ...item, anexos: item.anexos.filter((anexo) => anexo.id !== anexoId) } : item)) } }
}

// ---------------------------------------------------------------- pagamento

export type EntradaPagamento = { contratoId: string; data: string; valor: number; observacao: string }

export function registrarPagamentoEmpreitada(base: BaseDados, autorId: string, obraId: string, entrada: EntradaPagamento, relogio: Relogio): Resultado {
  const autor = ator(base, autorId)
  if (!autor || !podePagarEmpreitada(base, autorId, obraId)) return { ok: false, erro: SO_ADMIN_PAGA_EMPREITADA }
  const contrato = base.contratosEmpreitada.find((item) => item.id === entrada.contratoId && item.obraId === obraId)
  if (!contrato) return { ok: false, erro: 'Contrato não encontrado.' }
  if (contrato.situacao !== 'aprovado') return { ok: false, erro: 'Só um contrato aprovado recebe pagamento.' }
  if (!Number.isFinite(entrada.valor) || !(entrada.valor > 0)) return { ok: false, erro: 'Informe o valor pago.', erros: { valor: 'Informe o valor.' } }
  if (!dataValida(entrada.data)) return { ok: false, erro: 'Informe a data do pagamento.', erros: { data: 'Informe a data.' } }
  const pagamento: PagamentoEmpreitada = {
    id: relogio.novoId(), obraId, etapaId: contrato.etapaId, contratoId: contrato.id, data: entrada.data, valor: arredondar(entrada.valor),
    observacao: entrada.observacao.trim(), criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome,
  }
  return { ok: true, id: pagamento.id, base: { ...base, pagamentosEmpreitada: [...base.pagamentosEmpreitada, pagamento] } }
}

export function excluirPagamentoEmpreitada(base: BaseDados, autorId: string, pagamentoId: string): Resultado {
  const pagamento = base.pagamentosEmpreitada.find((item) => item.id === pagamentoId)
  if (!pagamento) return { ok: false, erro: 'Pagamento não encontrado.' }
  if (!ator(base, autorId) || !podePagarEmpreitada(base, autorId, pagamento.obraId)) return { ok: false, erro: SO_ADMIN_PAGA_EMPREITADA }
  return { ok: true, base: { ...base, pagamentosEmpreitada: base.pagamentosEmpreitada.filter((item) => item.id !== pagamentoId) } }
}
