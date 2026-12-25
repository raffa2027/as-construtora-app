import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { resumoDaObra } from '@/domain/orcamento'
import type { Resultado } from '@/domain/operacoes'
import { nomeDaPessoa, podeAprovarPedido, podeEditarPedido, podeVerPedido } from '@/domain/pedidos'
import { dataValida } from '@/domain/recebimentos'
import type { AnexoRecebimento, ArquivoRevisao, AvisoContrato, ParcelaContrato, BaseDados, ContratoEmpreitada, Etapa, PagamentoEmpreitada, Relogio, SituacaoContrato } from '@/domain/tipos'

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

export type EmpreitadaOrcada = { etapa: Etapa; empreitadaId: string; atividade: string; detalhe?: string; valor: number; empreiteiroId: string | null }

/** As empreitadas dos orçamentos aprovados: só a previsão, usada como referência do orçado. */
export function empreitadasOrcadas(base: BaseDados, obraId: string): EmpreitadaOrcada[] {
  const linhas: EmpreitadaOrcada[] = []
  for (const resumo of resumoDaObra(base, obraId).etapas) {
    for (const grupo of resumo.grupos) {
      for (const empreitada of grupo.vigente?.empreitadas ?? []) {
        linhas.push({ etapa: resumo.etapa, empreitadaId: empreitada.id, atividade: empreitada.atividade, ...(empreitada.detalhe ? { detalhe: empreitada.detalhe } : {}), valor: arredondar(Math.max(0, empreitada.valor)), empreiteiroId: empreitada.empreiteiroId })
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

export type EntradaParcela = { id?: string; rotulo: string; valor: number; data: string }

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
  /** Previsão de término, aaaa-mm-dd. Vazio quando ainda não há. */
  dataFim?: string
  /** Combinado de pagamento (sinal e parcelas). Sem este campo, o combinado atual é mantido. */
  parcelas?: EntradaParcela[]
  /** Só ao criar: o contrato assinado, já guardado no aparelho. */
  anexos?: ArquivoRevisao[]
}

function novoAnexo(arquivo: ArquivoRevisao, autor: { id: string; nome: string }, relogio: Relogio): AnexoRecebimento {
  return { ...arquivo, id: relogio.novoId(), criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome }
}

function novoAviso(texto: string, tipo: AvisoContrato['tipo'], autor: { id: string; nome: string }, relogio: Relogio, jaVisto: boolean): AvisoContrato {
  const agora = relogio.agora()
  return { id: relogio.novoId(), tipo, texto, porId: autor.id, porNome: autor.nome, em: agora, vistoEm: jaVisto ? agora : null, vistoPorNome: jaVisto ? autor.nome : null }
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
  if (!dataValida(entrada.data)) erros.data = 'Informe a data de início do contrato.'
  if (entrada.dataFim) {
    if (!dataValida(entrada.dataFim)) erros.dataFim = 'Informe uma data final válida.'
    else if (dataValida(entrada.data) && entrada.dataFim < entrada.data) erros.dataFim = 'A data final não pode ser antes do início.'
  }
  if (entrada.orcamentoEmpreitadaId && !empreitadasOrcadas(base, obraId).some((item) => item.empreitadaId === entrada.orcamentoEmpreitadaId && item.etapa.id === entrada.etapaId)) {
    erros.orcamentoEmpreitadaId = 'Esta empreitada não está no orçamento aprovado desta etapa.'
  }
  if (entrada.parcelas && entrada.parcelas.length > 0) {
    if (entrada.parcelas.some((item) => !Number.isFinite(item.valor) || !(item.valor > 0))) erros.parcelas = 'Todas as parcelas precisam de valor.'
    else if (entrada.parcelas.some((item) => !dataValida(item.data))) erros.parcelas = 'Todas as parcelas precisam de uma data válida.'
    else {
      const soma = arredondar(entrada.parcelas.reduce((total, item) => total + item.valor, 0))
      if (Math.abs(soma - arredondar(entrada.valor)) > 0.004) erros.parcelas = `As parcelas somam ${formatarMoeda(soma)} e o contrato ${formatarMoeda(entrada.valor)}. Ajuste para fechar.`
    }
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
  const parcelas: ParcelaContrato[] | null = entrada.parcelas
    ? entrada.parcelas.map((item) => ({ id: item.id ?? relogio.novoId(), rotulo: item.rotulo, valor: arredondar(item.valor), data: item.data }))
    : null
  const dados = {
    etapaId: entrada.etapaId, atividade: nomeDaAtividade, atividadeId: entrada.atividadeId, detalhe: entrada.detalhe.trim(), empreiteiroId: entrada.empreiteiroId, valor: arredondar(entrada.valor), data: entrada.data, dataFim: entrada.dataFim || null,
    observacao: entrada.observacao.trim(), orcamentoEmpreitadaId: entrada.orcamentoEmpreitadaId || null, atualizadoEm: agora,
  }
  if (!contratoId) {
    const numero = Math.max(0, ...base.contratosEmpreitada.filter((item) => item.obraId === obraId).map((item) => item.numero)) + 1
    const contrato: ContratoEmpreitada = {
      id: relogio.novoId(), obraId, numero, ...dados, anexos: (entrada.anexos ?? []).map((arquivo) => novoAnexo(arquivo, autor, relogio)),
      situacao: aprova ? 'aprovado' : 'aguardando', criadoEm: agora, criadoPorId: autor.id, criadoPorNome: autor.nome,
      decididoEm: aprova ? agora : null, decididoPorId: aprova ? autor.id : null, decididoPorNome: aprova ? autor.nome : null, motivoDevolucao: null,
      concluidaEm: null, concluidaPorNome: null, avisos: [], parcelas: parcelas ?? [],
    }
    return { ok: true, id: contrato.id, base: { ...base, contratosEmpreitada: [...base.contratosEmpreitada, contrato] } }
  }
  if (!atual) return { ok: false, erro: 'Contrato não encontrado.' }
  if (!aprova && atual.situacao === 'aprovado') return { ok: false, erro: 'Contrato já aprovado só pode ser corrigido pelo administrador.' }
  const pago = contratosDaObra(base, obraId).find((linha) => linha.contrato.id === atual.id)?.pago ?? 0
  if (dados.valor + 0.00001 < pago) return { ok: false, erro: `Já foram pagos ${pago.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}: o valor do contrato não pode ficar abaixo disso.`, erros: { valor: 'Abaixo do que já foi pago.' } }
  if (dados.etapaId !== atual.etapaId && pago > 0) return { ok: false, erro: 'Este contrato já tem pagamentos: não dá para mudar a etapa.', erros: { etapa: 'Já há pagamentos.' } }
  const avisos = aprova && atual.situacao === 'aprovado' && dados.dataFim !== atual.dataFim && dados.dataFim
    ? [...atual.avisos, novoAviso(atual.dataFim ? `Prazo alterado de ${formatarDataIso(atual.dataFim)} para ${formatarDataIso(dados.dataFim)}.` : `Prazo definido em ${formatarDataIso(dados.dataFim)}.`, 'prazo', autor, relogio, true)]
    : atual.avisos
  const parcelasFinais = parcelas ?? atual.parcelas
  const ligadas = base.pagamentosEmpreitada.filter((item) => item.contratoId === atual.id && item.parcelaId)
  if (ligadas.some((item) => !parcelasFinais.some((parcela) => parcela.id === item.parcelaId))) {
    return { ok: false, erro: 'Há pagamento ligado a uma parcela que foi retirada. Mantenha a parcela ou exclua o pagamento.', erros: { parcelas: 'Parcela com pagamento.' } }
  }
  if (!parcelas && parcelasFinais.length > 0 && Math.abs(arredondar(parcelasFinais.reduce((total, item) => total + item.valor, 0)) - dados.valor) > 0.004) {
    return { ok: false, erro: 'O valor do contrato mudou e as parcelas não fecham mais. Ajuste o combinado de pagamento.', erros: { parcelas: 'As parcelas não fecham o valor.' } }
  }
  const novo: ContratoEmpreitada = aprova
    ? { ...atual, ...dados, avisos, parcelas: parcelasFinais }
    : { ...atual, ...dados, parcelas: parcelasFinais, situacao: 'aguardando', decididoEm: null, decididoPorId: null, decididoPorNome: null, motivoDevolucao: null }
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

export type EntradaPagamento = { contratoId: string; data: string; valor: number; observacao: string; parcelaId?: string | null; /** Comprovante (foto ou PDF), opcional. */ anexos?: ArquivoRevisao[] }

export function registrarPagamentoEmpreitada(base: BaseDados, autorId: string, obraId: string, entrada: EntradaPagamento, relogio: Relogio): Resultado {
  const autor = ator(base, autorId)
  if (!autor || !podePagarEmpreitada(base, autorId, obraId)) return { ok: false, erro: SO_ADMIN_PAGA_EMPREITADA }
  const contrato = base.contratosEmpreitada.find((item) => item.id === entrada.contratoId && item.obraId === obraId)
  if (!contrato) return { ok: false, erro: 'Contrato não encontrado.' }
  if (contrato.situacao !== 'aprovado') return { ok: false, erro: 'Só um contrato aprovado recebe pagamento.' }
  if (!Number.isFinite(entrada.valor) || !(entrada.valor > 0)) return { ok: false, erro: 'Informe o valor pago.', erros: { valor: 'Informe o valor.' } }
  if (!dataValida(entrada.data)) return { ok: false, erro: 'Informe a data do pagamento.', erros: { data: 'Informe a data.' } }
  if (entrada.parcelaId && !contrato.parcelas.some((item) => item.id === entrada.parcelaId)) return { ok: false, erro: 'Parcela não encontrada neste contrato.' }
  // Nunca pagar mais do que foi contratado.
  const jaPago = arredondar(base.pagamentosEmpreitada.filter((item) => item.contratoId === contrato.id).reduce((soma, item) => soma + item.valor, 0))
  const saldo = arredondar(contrato.valor - jaPago)
  if (arredondar(entrada.valor) > saldo + 0.004) {
    return { ok: false, erro: `Este pagamento passa do valor contratado. Saldo a pagar: ${formatarMoeda(Math.max(0, saldo))}.`, erros: { valor: 'Acima do saldo do contrato.' } }
  }
  const pagamento: PagamentoEmpreitada = {
    id: relogio.novoId(), obraId, etapaId: contrato.etapaId, contratoId: contrato.id, parcelaId: entrada.parcelaId || null, anexos: (entrada.anexos ?? []).map((arquivo) => novoAnexo(arquivo, autor, relogio)), data: entrada.data, valor: arredondar(entrada.valor),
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

// ---------------------------------------------------------------- prazo e conclusão

/** Faltando quantos dias para a data final, o app começa a alertar. */
export const DIAS_DE_AVISO_DO_PRAZO = 5

export const SO_ADMIN_REABRE_CONTRATO = 'Só o administrador reabre uma empreitada concluída.'

function trocar(base: BaseDados, novo: ContratoEmpreitada): BaseDados {
  return { ...base, contratosEmpreitada: base.contratosEmpreitada.map((item) => (item.id === novo.id ? novo : item)) }
}

function contratoDoUsuario(base: BaseDados, autorId: string, contratoId: string): { contrato: ContratoEmpreitada; autor: { id: string; nome: string }; aprova: boolean } | Resultado {
  const contrato = base.contratosEmpreitada.find((item) => item.id === contratoId)
  if (!contrato) return { ok: false, erro: 'Contrato não encontrado.' }
  const autor = ator(base, autorId)
  const aprova = podeAprovarContrato(base, autorId, contrato.obraId)
  if (!autor || !(aprova || podeProporContrato(base, autorId, contrato.obraId))) return { ok: false, erro: SEM_PERMISSAO_CONTRATO }
  return { contrato, autor, aprova }
}

/** Dias entre hoje e a data final: negativo quando já passou. */
export function diasParaOPrazo(dataFim: string, hoje: string): number {
  return Math.round((Date.parse(dataFim) - Date.parse(hoje)) / 86_400_000)
}

export function textoDoPrazo(dias: number): string {
  if (dias < 0) return `vencida há ${-dias} ${dias === -1 ? 'dia' : 'dias'}`
  if (dias === 0) return 'vence hoje'
  if (dias === 1) return 'vence amanhã'
  return `faltam ${dias} dias`
}

/** Prorrogar ou adiantar a data final. O engenheiro pode, sem limite, mas o motivo é obrigatório e o administrador é avisado. */
export function alterarPrazoContrato(base: BaseDados, autorId: string, contratoId: string, novaData: string, motivo: string, relogio: Relogio): Resultado {
  const achado = contratoDoUsuario(base, autorId, contratoId)
  if ('ok' in achado) return achado
  const { contrato, autor, aprova } = achado
  if (contrato.situacao !== 'aprovado') return { ok: false, erro: 'O prazo só muda aqui depois de o contrato ser aprovado. Antes, corrija o contrato.' }
  if (contrato.concluidaEm && !aprova) return { ok: false, erro: 'Empreitada concluída: só o administrador altera o prazo.' }
  if (!dataValida(novaData)) return { ok: false, erro: 'Informe a nova data final.', erros: { dataFim: 'Informe a data.' } }
  if (novaData < contrato.data) return { ok: false, erro: 'A data final não pode ser antes do início do contrato.', erros: { dataFim: 'Antes do início.' } }
  if (novaData === contrato.dataFim) return { ok: false, erro: 'Esta já é a data final do contrato.', erros: { dataFim: 'Sem mudança.' } }
  if (!motivo.trim()) return { ok: false, erro: 'Diga o motivo da mudança de prazo.', erros: { motivo: 'Informe o motivo.' } }
  const texto = `${contrato.dataFim ? `Prazo alterado de ${formatarDataIso(contrato.dataFim)} para ${formatarDataIso(novaData)}` : `Prazo definido em ${formatarDataIso(novaData)}`}. Motivo: ${motivo.trim()}`
  const novo: ContratoEmpreitada = { ...contrato, dataFim: novaData, atualizadoEm: relogio.agora(), avisos: [...contrato.avisos, novoAviso(texto, 'prazo', autor, relogio, aprova)] }
  return { ok: true, id: contrato.id, base: trocar(base, novo) }
}

/** O engenheiro ou o administrador marca a empreitada como concluída. Concluída não quer dizer paga: o saldo continua a pagar. */
export function concluirContrato(base: BaseDados, autorId: string, contratoId: string, data: string, relogio: Relogio): Resultado {
  const achado = contratoDoUsuario(base, autorId, contratoId)
  if ('ok' in achado) return achado
  const { contrato, autor, aprova } = achado
  if (contrato.situacao !== 'aprovado') return { ok: false, erro: 'Só um contrato aprovado é concluído.' }
  if (contrato.concluidaEm) return { ok: false, erro: 'Esta empreitada já está concluída. Atualize a tela.' }
  if (!dataValida(data)) return { ok: false, erro: 'Informe a data de conclusão.', erros: { conclusao: 'Informe a data.' } }
  if (data < contrato.data) return { ok: false, erro: 'A conclusão não pode ser antes do início do contrato.', erros: { conclusao: 'Antes do início.' } }
  const novo: ContratoEmpreitada = {
    ...contrato, concluidaEm: data, concluidaPorNome: autor.nome, atualizadoEm: relogio.agora(),
    avisos: [...contrato.avisos, novoAviso(`Empreitada concluída em ${formatarDataIso(data)}.`, 'conclusao', autor, relogio, aprova)],
  }
  return { ok: true, id: contrato.id, base: trocar(base, novo) }
}

export function reabrirContrato(base: BaseDados, autorId: string, contratoId: string, relogio: Relogio): Resultado {
  const contrato = base.contratosEmpreitada.find((item) => item.id === contratoId)
  if (!contrato) return { ok: false, erro: 'Contrato não encontrado.' }
  const autor = ator(base, autorId)
  if (!autor || !podeAprovarContrato(base, autorId, contrato.obraId)) return { ok: false, erro: SO_ADMIN_REABRE_CONTRATO }
  if (!contrato.concluidaEm) return { ok: false, erro: 'Esta empreitada não está concluída. Atualize a tela.' }
  const novo: ContratoEmpreitada = {
    ...contrato, concluidaEm: null, concluidaPorNome: null, atualizadoEm: relogio.agora(),
    avisos: [...contrato.avisos, novoAviso('Empreitada reaberta.', 'reabertura', autor, relogio, true)],
  }
  return { ok: true, id: contrato.id, base: trocar(base, novo) }
}

export type AvisoPendente = { contrato: ContratoEmpreitada; aviso: AvisoContrato }

/** Mudanças de prazo e conclusões feitas pelo engenheiro que o administrador ainda não marcou como vistas. */
export function avisosDeContratoNaoVistos(base: BaseDados, usuarioId: string, contratoId?: string): AvisoPendente[] {
  const pendentes: AvisoPendente[] = []
  for (const contrato of base.contratosEmpreitada) {
    if ((contratoId && contrato.id !== contratoId) || !podeAprovarContrato(base, usuarioId, contrato.obraId)) continue
    for (const aviso of contrato.avisos) if (!aviso.vistoEm) pendentes.push({ contrato, aviso })
  }
  return pendentes.sort((a, b) => a.aviso.em.localeCompare(b.aviso.em))
}

export function marcarAvisoDeContratoVisto(base: BaseDados, autorId: string, contratoId: string, avisoId: string, relogio: Relogio): Resultado {
  const contrato = base.contratosEmpreitada.find((item) => item.id === contratoId)
  if (!contrato) return { ok: false, erro: 'Contrato não encontrado.' }
  const autor = ator(base, autorId)
  if (!autor || !podeAprovarContrato(base, autorId, contrato.obraId)) return { ok: false, erro: 'Só o administrador marca um aviso como visto.' }
  if (!contrato.avisos.some((item) => item.id === avisoId)) return { ok: false, erro: 'Aviso não encontrado.' }
  const agora = relogio.agora()
  const avisos = contrato.avisos.map((item) => (item.id === avisoId ? { ...item, vistoEm: agora, vistoPorNome: autor.nome } : item))
  return { ok: true, id: contrato.id, base: trocar(base, { ...contrato, avisos, atualizadoEm: agora }) }
}

export type ContratoComPrazo = { contrato: ContratoEmpreitada; dias: number }

/** Contratos aprovados e ainda não concluídos que vencem em até 5 dias ou já venceram, nas obras em que a pessoa atua. */
export function contratosComPrazoProximo(base: BaseDados, usuarioId: string, hoje: string): ContratoComPrazo[] {
  return base.contratosEmpreitada
    .filter((item) => item.situacao === 'aprovado' && item.dataFim && !item.concluidaEm && (podeProporContrato(base, usuarioId, item.obraId) || podeAprovarContrato(base, usuarioId, item.obraId)))
    .map((contrato) => ({ contrato, dias: diasParaOPrazo(contrato.dataFim!, hoje) }))
    .filter((item) => item.dias <= DIAS_DE_AVISO_DO_PRAZO)
    .sort((a, b) => a.dias - b.dias)
}

// ---------------------------------------------------------------- combinado de pagamento

export type SituacaoParcela = 'paga' | 'parcial' | 'atrasada' | 'a_pagar'

export const ROTULO_SITUACAO_PARCELA: Record<SituacaoParcela, string> = { paga: 'Paga', parcial: 'Paga em parte', atrasada: 'Atrasada', a_pagar: 'A pagar' }

export type LinhaDeParcela = { parcela: ParcelaContrato; pago: number; falta: number; situacao: SituacaoParcela; dias: number }

/** As parcelas do contrato com quanto já foi pago em cada uma. Pagamento avulso (sem parcela) não quita parcela. */
export function parcelasDoContrato(base: BaseDados, contrato: ContratoEmpreitada, hoje: string): LinhaDeParcela[] {
  return contrato.parcelas.map((parcela) => {
    const pago = arredondar(base.pagamentosEmpreitada.filter((item) => item.contratoId === contrato.id && item.parcelaId === parcela.id).reduce((soma, item) => soma + item.valor, 0))
    const falta = arredondar(parcela.valor - pago)
    const dias = diasParaOPrazo(parcela.data, hoje)
    const situacao: SituacaoParcela = falta <= 0.004 ? 'paga' : dias < 0 ? 'atrasada' : pago > 0 ? 'parcial' : 'a_pagar'
    return { parcela, pago, falta, situacao, dias }
  })
}

/** Quantos dias antes da data prevista a parcela passa a alertar. */
export const DIAS_DE_AVISO_DA_PARCELA = 3

export type ParcelaEmAtencao = LinhaDeParcela & { contrato: ContratoEmpreitada }

/** Parcelas não pagas, atrasadas ou que vencem em até 3 dias. Só quem paga (o administrador) é avisado. */
export function parcelasEmAtencao(base: BaseDados, usuarioId: string, hoje: string): ParcelaEmAtencao[] {
  const em: ParcelaEmAtencao[] = []
  for (const contrato of base.contratosEmpreitada) {
    if (contrato.situacao !== 'aprovado' || !podePagarEmpreitada(base, usuarioId, contrato.obraId)) continue
    for (const linha of parcelasDoContrato(base, contrato, hoje)) {
      if (linha.situacao !== 'paga' && linha.dias <= DIAS_DE_AVISO_DA_PARCELA) em.push({ ...linha, contrato })
    }
  }
  return em.sort((a, b) => a.dias - b.dias)
}

/** Todas as parcelas dos contratos aprovados, para a tela de Contas a pagar. Só quem paga (o administrador). */
export function parcelasDeEmpreitadaParaPagar(base: BaseDados, usuarioId: string, hoje: string): ParcelaEmAtencao[] {
  const lista: ParcelaEmAtencao[] = []
  for (const contrato of base.contratosEmpreitada) {
    if (contrato.situacao !== 'aprovado' || !podePagarEmpreitada(base, usuarioId, contrato.obraId)) continue
    for (const linha of parcelasDoContrato(base, contrato, hoje)) lista.push({ ...linha, contrato })
  }
  return lista
}

/** Dá a baixa na parcela pelo que falta, na data informada. */
export function darBaixaNaParcelaDeEmpreitada(base: BaseDados, autorId: string, contratoId: string, parcelaId: string, data: string, relogio: Relogio): Resultado {
  const contrato = base.contratosEmpreitada.find((item) => item.id === contratoId)
  const linha = contrato ? parcelasDoContrato(base, contrato, data).find((item) => item.parcela.id === parcelaId) : undefined
  if (!contrato || !linha) return { ok: false, erro: 'Parcela não encontrada.' }
  if (linha.falta <= 0.004) return { ok: false, erro: 'Esta parcela já está paga.' }
  return registrarPagamentoEmpreitada(base, autorId, contrato.obraId, { contratoId, data, valor: linha.falta, observacao: '', parcelaId }, relogio)
}

/** Desfaz a baixa da parcela: apaga o pagamento ligado a ela, e a parcela volta a ficar em aberto. */
export function desfazerBaixaDaParcelaDeEmpreitada(base: BaseDados, autorId: string, contratoId: string, parcelaId: string): Resultado {
  const contrato = base.contratosEmpreitada.find((item) => item.id === contratoId)
  if (!contrato) return { ok: false, erro: 'Contrato não encontrado.' }
  if (!ator(base, autorId) || !podePagarEmpreitada(base, autorId, contrato.obraId)) return { ok: false, erro: SO_ADMIN_PAGA_EMPREITADA }
  if (!base.pagamentosEmpreitada.some((item) => item.contratoId === contratoId && item.parcelaId === parcelaId)) return { ok: false, erro: 'Esta parcela não tem pagamento ligado a ela. Abra o contrato para ver os pagamentos.' }
  return { ok: true, base: { ...base, pagamentosEmpreitada: base.pagamentosEmpreitada.filter((item) => !(item.contratoId === contratoId && item.parcelaId === parcelaId)) } }
}

function somarDias(iso: string, dias: number): string {
  const data = new Date(`${iso}T00:00:00Z`)
  data.setUTCDate(data.getUTCDate() + dias)
  return data.toISOString().slice(0, 10)
}

/**
 * Gera o sinal (opcional, na data do contrato) e as parcelas semanais: a primeira na data escolhida e as outras a cada 7 dias.
 * A última parcela absorve a diferença de centavos.
 */
export function gerarCronograma(total: number, sinal: number, quantidade: number, primeiraData: string, dataSinal: string): { ok: true; parcelas: EntradaParcela[] } | { ok: false; erro: string } {
  if (!Number.isFinite(total) || !(total > 0)) return { ok: false, erro: 'Informe antes o valor do contrato.' }
  if (!Number.isFinite(sinal) || sinal < 0) return { ok: false, erro: 'Informe o sinal em números.' }
  if (!Number.isInteger(quantidade) || quantidade < 0 || quantidade > 104) return { ok: false, erro: 'O número de parcelas deve ser de 0 a 104.' }
  if (sinal <= 0 && quantidade === 0) return { ok: false, erro: 'Informe o sinal, o número de parcelas, ou os dois.' }
  if (sinal > total + 0.004) return { ok: false, erro: 'O sinal não pode ser maior que o valor do contrato.' }
  if (quantidade > 0 && sinal >= total - 0.004) return { ok: false, erro: 'O sinal já é o valor todo do contrato. Tire as parcelas ou diminua o sinal.' }
  if (sinal > 0 && !dataValida(dataSinal)) return { ok: false, erro: 'Informe antes a data de início do contrato: o sinal é pago nela.' }
  if (quantidade > 0 && !dataValida(primeiraData)) return { ok: false, erro: 'Informe a data da primeira parcela.' }
  const parcelas: EntradaParcela[] = []
  if (sinal > 0) parcelas.push({ rotulo: 'Sinal', valor: arredondar(sinal), data: dataSinal })
  if (quantidade > 0) {
    const saldo = arredondar(total - sinal)
    const cada = Math.floor((saldo / quantidade) * 100) / 100
    for (let i = 0; i < quantidade; i += 1) {
      const valor = i === quantidade - 1 ? arredondar(saldo - cada * (quantidade - 1)) : cada
      parcelas.push({ rotulo: `Parcela ${i + 1}`, valor, data: somarDias(primeiraData, i * 7) })
    }
  }
  return { ok: true, parcelas }
}

// ---------------------------------------------------------------- comprovante do pagamento

export const SO_ADMIN_ANEXA_COMPROVANTE = 'Só o administrador anexa ou remove o comprovante de um pagamento.'

/** Acrescenta o comprovante (PDF ou foto) a um pagamento já registrado. */
export function anexarAoPagamento(base: BaseDados, autorId: string, pagamentoId: string, arquivos: ArquivoRevisao[], relogio: Relogio): Resultado {
  const pagamento = base.pagamentosEmpreitada.find((item) => item.id === pagamentoId)
  if (!pagamento) return { ok: false, erro: 'Pagamento não encontrado.' }
  const autor = ator(base, autorId)
  if (!autor || !podePagarEmpreitada(base, autorId, pagamento.obraId)) return { ok: false, erro: SO_ADMIN_ANEXA_COMPROVANTE }
  if (arquivos.length === 0) return { ok: false, erro: 'Escolha a foto ou o PDF do comprovante.' }
  const novos = arquivos.map((arquivo) => novoAnexo(arquivo, autor, relogio))
  return { ok: true, id: pagamento.id, base: { ...base, pagamentosEmpreitada: base.pagamentosEmpreitada.map((item) => (item.id === pagamento.id ? { ...item, anexos: [...item.anexos, ...novos] } : item)) } }
}

export function removerAnexoDoPagamento(base: BaseDados, autorId: string, pagamentoId: string, anexoId: string): Resultado {
  const pagamento = base.pagamentosEmpreitada.find((item) => item.id === pagamentoId)
  if (!pagamento) return { ok: false, erro: 'Pagamento não encontrado.' }
  if (!ator(base, autorId) || !podePagarEmpreitada(base, autorId, pagamento.obraId)) return { ok: false, erro: SO_ADMIN_ANEXA_COMPROVANTE }
  if (!pagamento.anexos.some((item) => item.id === anexoId)) return { ok: false, erro: 'Anexo não encontrado.' }
  return { ok: true, base: { ...base, pagamentosEmpreitada: base.pagamentosEmpreitada.map((item) => (item.id === pagamento.id ? { ...item, anexos: item.anexos.filter((anexo) => anexo.id !== anexoId) } : item)) } }
}

/** Pagamentos sem comprovante, nas obras em que a pessoa paga (o administrador). É o que gera o alerta. */
export function pagamentosSemComprovante(base: BaseDados, usuarioId: string): PagamentoEmpreitada[] {
  return base.pagamentosEmpreitada
    .filter((item) => item.anexos.length === 0 && podePagarEmpreitada(base, usuarioId, item.obraId))
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))
}

// ---------------------------------------------------------------- reajuste do combinado

/** Parcelas que já receberam algum pagamento: não se mexe nelas. */
export function parcelasTravadas(base: BaseDados, contrato: ContratoEmpreitada): string[] {
  return contrato.parcelas.filter((parcela) => base.pagamentosEmpreitada.some((item) => item.contratoId === contrato.id && item.parcelaId === parcela.id)).map((parcela) => parcela.id)
}

/**
 * Reajusta data e valor das parcelas ainda não pagas e, se quiser, a data final, tudo numa gravação só (um aviso só ao administrador).
 * Parcela com pagamento não muda. A soma continua igual ao valor do contrato. O motivo é obrigatório. Depois de concluída, só o administrador.
 */
export function reajustarCombinado(
  base: BaseDados, autorId: string, contratoId: string, mudanca: { parcelas?: EntradaParcela[]; dataFim?: string }, motivo: string, relogio: Relogio,
): Resultado {
  const achado = contratoDoUsuario(base, autorId, contratoId)
  if ('ok' in achado) return achado
  const { contrato, autor, aprova } = achado
  if (contrato.situacao !== 'aprovado') return { ok: false, erro: 'O combinado só é reajustado aqui depois de o contrato ser aprovado. Antes, corrija o contrato.' }
  if (contrato.concluidaEm && !aprova) return { ok: false, erro: 'Empreitada concluída: só o administrador reajusta o combinado.' }
  const partes: string[] = []
  let parcelas = contrato.parcelas
  if (mudanca.parcelas) {
    const travadas = parcelasTravadas(base, contrato)
    for (const id of travadas) {
      const original = contrato.parcelas.find((item) => item.id === id)!
      const nova = mudanca.parcelas.find((item) => item.id === id)
      if (!nova || nova.rotulo !== original.rotulo || arredondar(nova.valor) !== original.valor || nova.data !== original.data) {
        return { ok: false, erro: `${original.rotulo} já tem pagamento: não dá para alterá-la.`, erros: { parcelas: 'Parcela com pagamento.' } }
      }
    }
    if (mudanca.parcelas.some((item) => !Number.isFinite(item.valor) || !(item.valor > 0))) return { ok: false, erro: 'Todas as parcelas precisam de valor.', erros: { parcelas: 'Informe os valores.' } }
    if (mudanca.parcelas.some((item) => !dataValida(item.data))) return { ok: false, erro: 'Todas as parcelas precisam de uma data válida.', erros: { parcelas: 'Informe as datas.' } }
    const soma = arredondar(mudanca.parcelas.reduce((total, item) => total + item.valor, 0))
    if (mudanca.parcelas.length > 0 && Math.abs(soma - contrato.valor) > 0.004) {
      return { ok: false, erro: `As parcelas somam ${formatarMoeda(soma)} e o contrato ${formatarMoeda(contrato.valor)}. Ajuste para fechar.`, erros: { parcelas: 'Não fecha o contrato.' } }
    }
    const novas: ParcelaContrato[] = mudanca.parcelas.map((item) => ({ id: item.id ?? relogio.novoId(), rotulo: item.rotulo, valor: arredondar(item.valor), data: item.data }))
    for (const nova of novas) {
      const antiga = contrato.parcelas.find((item) => item.id === nova.id)
      if (!antiga) partes.push(`${nova.rotulo} incluída (${formatarMoeda(nova.valor)} em ${formatarDataIso(nova.data)})`)
      else {
        if (antiga.data !== nova.data) partes.push(`${nova.rotulo}: data de ${formatarDataIso(antiga.data)} para ${formatarDataIso(nova.data)}`)
        if (antiga.valor !== nova.valor) partes.push(`${nova.rotulo}: valor de ${formatarMoeda(antiga.valor)} para ${formatarMoeda(nova.valor)}`)
      }
    }
    for (const antiga of contrato.parcelas) if (!novas.some((item) => item.id === antiga.id)) partes.push(`${antiga.rotulo} retirada`)
    parcelas = novas
  }
  let dataFim = contrato.dataFim
  if (mudanca.dataFim && mudanca.dataFim !== contrato.dataFim) {
    if (!dataValida(mudanca.dataFim)) return { ok: false, erro: 'Informe uma data final válida.', erros: { dataFim: 'Data inválida.' } }
    if (mudanca.dataFim < contrato.data) return { ok: false, erro: 'A data final não pode ser antes do início do contrato.', erros: { dataFim: 'Antes do início.' } }
    partes.push(contrato.dataFim ? `prazo de ${formatarDataIso(contrato.dataFim)} para ${formatarDataIso(mudanca.dataFim)}` : `prazo definido em ${formatarDataIso(mudanca.dataFim)}`)
    dataFim = mudanca.dataFim
  }
  if (partes.length === 0) return { ok: false, erro: 'Nada mudou no combinado nem no prazo.' }
  if (!motivo.trim()) return { ok: false, erro: 'Diga o motivo da mudança.', erros: { motivo: 'Informe o motivo.' } }
  const mexeuNasParcelas = partes.some((texto) => !texto.startsWith('prazo'))
  const aviso = novoAviso(`${partes.join('; ')}. Motivo: ${motivo.trim()}`, mexeuNasParcelas ? 'cronograma' : 'prazo', autor, relogio, aprova)
  const novo: ContratoEmpreitada = { ...contrato, parcelas, dataFim, atualizadoEm: relogio.agora(), avisos: [...contrato.avisos, aviso] }
  return { ok: true, id: contrato.id, base: trocar(base, novo) }
}
