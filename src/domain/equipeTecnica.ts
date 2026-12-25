import { podeGerirCategorias } from '@/domain/categoriasDespesa'
import { formatarMoeda } from '@/domain/datas'
import { diasParaOPrazo, type LinhaDeParcela, type SituacaoParcela } from '@/domain/empreitadas'
import type { Resultado } from '@/domain/operacoes'
import { dataValida } from '@/domain/recebimentos'
import type { AnexoRecebimento, ArquivoRevisao, BaseDados, ContratoServico, FuncaoServico, ParcelaContrato, Relogio } from '@/domain/tipos'

/**
 * Equipe técnica (engenheiro e encarregado) por contrato de prestação de serviço, com parcelas mensais. Só o administrador vê, lança e exclui:
 * o engenheiro nem recebe estes dados do banco. Pagamentos e gratificações ficam dentro do contrato de quem os recebeu. É registro do que
 * foi feito fora do aplicativo. A gratificação fica fora do valor contratado.
 */

export const ID_CATEGORIA_ENGENHEIRO = 'cat-equipe-tecnica--engenheiro'
export const ID_CATEGORIA_ENCARREGADO = 'cat-equipe-tecnica--encarregado'
export const ID_CATEGORIA_GRATIFICACAO = 'cat-gratificacões'
/** Separa, no id de uma linha do resumo, a categoria de base, a função e a pessoa. */
export const SEPARADOR = '::'
export const MAXIMO_DE_MESES = 60
export const DIAS_DE_AVISO_DA_PARCELA_DE_SERVICO = 3
export const SO_ADMIN_EQUIPE = 'A equipe técnica é só do administrador.'
export const ROTULO_FUNCAO: Record<FuncaoServico, string> = { engenheiro: 'Engenheiro', encarregado: 'Encarregado' }

export const podeGerirEquipeTecnica = podeGerirCategorias

const arredondar = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100
const ator = (base: BaseDados, usuarioId: string) => base.usuarios.find((item) => item.id === usuarioId) ?? null

export const tituloDoContratoServico = (numero: number) => `Contrato de serviço ${String(numero).padStart(2, '0')}`

function novoAnexo(arquivo: ArquivoRevisao, autor: { id: string; nome: string }, relogio: Relogio): AnexoRecebimento {
  return { ...arquivo, id: relogio.novoId(), criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome }
}

export const categoriaDaFuncao = (funcao: FuncaoServico) => (funcao === 'engenheiro' ? ID_CATEGORIA_ENGENHEIRO : ID_CATEGORIA_ENCARREGADO)

/** Os parceiros cadastrados com o papel de engenheiro ou de encarregado. */
export const parceirosDaFuncao = (base: Pick<BaseDados, 'pessoas'>, funcao: FuncaoServico) =>
  base.pessoas.filter((item) => item.papeis.includes(funcao === 'engenheiro' ? 'ENGENHEIRO' : 'ENCARREGADO')).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

/** Soma `meses` meses a uma data aaaa-mm-dd, mantendo o dia (ou o último dia do mês, se ele não existir). */
function somarMesesNaData(iso: string, meses: number): string {
  const [ano, mes, dia] = iso.split('-').map(Number)
  const total = ano * 12 + (mes - 1) + meses
  const novoAno = Math.floor(total / 12)
  const novoMes = (total % 12) + 1
  const ultimo = new Date(Date.UTC(novoAno, novoMes, 0)).getUTCDate()
  return `${novoAno}-${String(novoMes).padStart(2, '0')}-${String(Math.min(dia, ultimo)).padStart(2, '0')}`
}

/** Uma parcela por mês, a partir do início, no mesmo dia, enquanto a data não passa do fim. */
export function gerarParcelasMensais(valorMensal: number, inicio: string, fim: string): { ok: true; datas: string[]; total: number } | { ok: false; erro: string } {
  if (!Number.isFinite(valorMensal) || !(valorMensal > 0)) return { ok: false, erro: 'Informe o valor mensal.' }
  if (!dataValida(inicio)) return { ok: false, erro: 'Informe a data de início.' }
  if (!dataValida(fim)) return { ok: false, erro: 'Informe a data final.' }
  if (fim < inicio) return { ok: false, erro: 'A data final não pode ser antes do início.' }
  const datas: string[] = []
  for (let i = 0; i <= MAXIMO_DE_MESES; i += 1) {
    const data = somarMesesNaData(inicio, i)
    if (data > fim) break
    datas.push(data)
  }
  if (datas.length > MAXIMO_DE_MESES) return { ok: false, erro: `No máximo ${MAXIMO_DE_MESES} meses por contrato.` }
  return { ok: true, datas, total: arredondar(valorMensal * datas.length) }
}

export type EntradaContratoServico = {
  funcao: FuncaoServico
  pessoaId: string
  valorMensal: number
  inicio: string
  fim: string
  observacao: string
  anexos?: ArquivoRevisao[]
}

export function salvarContratoServico(base: BaseDados, autorId: string, obraId: string, entrada: EntradaContratoServico, relogio: Relogio): Resultado {
  const autor = ator(base, autorId)
  if (!autor || !podeGerirEquipeTecnica(base, autorId)) return { ok: false, erro: SO_ADMIN_EQUIPE }
  if (!base.obras.some((item) => item.id === obraId)) return { ok: false, erro: 'Obra não encontrada.' }
  const erros: Record<string, string> = {}
  if (!['engenheiro', 'encarregado'].includes(entrada.funcao)) erros.funcao = 'Escolha engenheiro ou encarregado.'
  const pessoa = parceirosDaFuncao(base, entrada.funcao).find((item) => item.id === entrada.pessoaId)
  if (!pessoa) erros.pessoaId = `Escolha um parceiro cadastrado como ${entrada.funcao === 'engenheiro' ? 'engenheiro' : 'encarregado'}.`
  const geradas = gerarParcelasMensais(entrada.valorMensal, entrada.inicio, entrada.fim)
  if (!geradas.ok) {
    if (!Number.isFinite(entrada.valorMensal) || !(entrada.valorMensal > 0)) erros.valorMensal = geradas.erro
    else if (!dataValida(entrada.inicio)) erros.inicio = geradas.erro
    else erros.fim = geradas.erro
  }
  const primeiro = Object.values(erros)[0]
  if (primeiro || !geradas.ok || !pessoa) return { ok: false, erro: primeiro ?? 'Revise o contrato.', erros }
  const parcelas: ParcelaContrato[] = geradas.datas.map((data, i) => ({ id: relogio.novoId(), rotulo: `Mês ${i + 1}`, valor: arredondar(entrada.valorMensal), data }))
  const numero = Math.max(0, ...base.contratosServico.filter((item) => item.obraId === obraId).map((item) => item.numero)) + 1
  const contrato: ContratoServico = {
    id: relogio.novoId(), obraId, numero, pessoaId: pessoa.id, funcao: entrada.funcao, valorMensal: arredondar(entrada.valorMensal), valor: geradas.total,
    inicio: entrada.inicio, fim: entrada.fim, observacao: entrada.observacao.trim(), anexos: (entrada.anexos ?? []).map((arquivo) => novoAnexo(arquivo, autor, relogio)),
    parcelas, pagamentos: [], gratificacoes: [], criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome,
  }
  return { ok: true, id: contrato.id, base: { ...base, contratosServico: [...base.contratosServico, contrato] } }
}

export type EntradaEdicaoServico = { pessoaId: string; valorMensal: number; inicio: string; fim: string; observacao: string }

/**
 * Edita o contrato. Parcela com pagamento ligado não muda (nem valor nem data); as ainda sem pagamento são refeitas pelo novo valor mensal
 * e pelas novas datas. O parceiro só troca enquanto não há pagamento. O contrato nunca fica com menos do que já foi pago.
 */
export function editarContratoServico(base: BaseDados, autorId: string, contratoId: string, entrada: EntradaEdicaoServico, relogio: Relogio): Resultado {
  const achado = achar(base, autorId, contratoId)
  if (falhou(achado)) return achado
  const { contrato } = achado
  const erros: Record<string, string> = {}
  const pessoa = parceirosDaFuncao(base, contrato.funcao).find((item) => item.id === entrada.pessoaId)
  if (!pessoa) erros.pessoaId = `Escolha um parceiro cadastrado como ${contrato.funcao === 'engenheiro' ? 'engenheiro' : 'encarregado'}.`
  else if (pessoa.id !== contrato.pessoaId && (contrato.pagamentos.length > 0 || contrato.gratificacoes.length > 0)) {
    erros.pessoaId = 'O parceiro só pode ser trocado enquanto não há pagamento nem gratificação.'
  }
  const geradas = gerarParcelasMensais(entrada.valorMensal, entrada.inicio, entrada.fim)
  if (!geradas.ok) {
    if (!Number.isFinite(entrada.valorMensal) || !(entrada.valorMensal > 0)) erros.valorMensal = geradas.erro
    else if (!dataValida(entrada.inicio)) erros.inicio = geradas.erro
    else erros.fim = geradas.erro
  }
  const primeiro = Object.values(erros)[0]
  if (primeiro || !geradas.ok || !pessoa) return { ok: false, erro: primeiro ?? 'Revise o contrato.', erros }
  const travadas = contrato.parcelas.filter((parcela) => contrato.pagamentos.some((item) => item.parcelaId === parcela.id))
  const datasTravadas = new Set(travadas.map((parcela) => parcela.data))
  const novas: ParcelaContrato[] = geradas.datas
    .filter((data) => !datasTravadas.has(data))
    .map((data) => ({ id: relogio.novoId(), rotulo: '', valor: arredondar(entrada.valorMensal), data }))
  const parcelas = [...travadas, ...novas].sort((a, b) => a.data.localeCompare(b.data)).map((parcela, i) => ({ ...parcela, rotulo: `Mês ${i + 1}` }))
  const valor = arredondar(parcelas.reduce((soma, parcela) => soma + parcela.valor, 0))
  const pago = pagoDoContratoServico(contrato)
  if (pago > valor + 0.004) {
    return { ok: false, erro: `O contrato ficaria com ${formatarMoeda(valor)}, menos do que já foi pago (${formatarMoeda(pago)}). Ajuste as datas ou o valor.`, erros: { valorMensal: 'Abaixo do que já foi pago.' } }
  }
  const novo: ContratoServico = { ...contrato, pessoaId: pessoa.id, valorMensal: arredondar(entrada.valorMensal), inicio: entrada.inicio, fim: entrada.fim, observacao: entrada.observacao.trim(), parcelas, valor }
  return { ok: true, id: contrato.id, base: trocar(base, novo) }
}

function achar(base: BaseDados, autorId: string, contratoId: string): { contrato: ContratoServico; autor: { id: string; nome: string } } | Resultado {
  const autor = ator(base, autorId)
  if (!autor || !podeGerirEquipeTecnica(base, autorId)) return { ok: false, erro: SO_ADMIN_EQUIPE }
  const contrato = base.contratosServico.find((item) => item.id === contratoId)
  if (!contrato) return { ok: false, erro: 'Contrato não encontrado.' }
  return { contrato, autor }
}
const falhou = (valor: { contrato: ContratoServico } | Resultado): valor is Resultado => 'ok' in valor

function trocar(base: BaseDados, novo: ContratoServico): BaseDados {
  return { ...base, contratosServico: base.contratosServico.map((item) => (item.id === novo.id ? novo : item)) }
}

export const pagoDoContratoServico = (contrato: ContratoServico) => arredondar(contrato.pagamentos.reduce((soma, item) => soma + item.valor, 0))
export const gratificadoDoContratoServico = (contrato: ContratoServico) => arredondar(contrato.gratificacoes.reduce((soma, item) => soma + item.valor, 0))

export type EntradaPagamentoServico = { data: string; valor: number; observacao: string; parcelaId?: string | null; anexos?: ArquivoRevisao[] }

export function registrarPagamentoServico(base: BaseDados, autorId: string, contratoId: string, entrada: EntradaPagamentoServico, relogio: Relogio): Resultado {
  const achado = achar(base, autorId, contratoId)
  if (falhou(achado)) return achado
  const { contrato, autor } = achado
  if (!Number.isFinite(entrada.valor) || !(entrada.valor > 0)) return { ok: false, erro: 'Informe o valor pago.', erros: { valor: 'Informe o valor.' } }
  if (!dataValida(entrada.data)) return { ok: false, erro: 'Informe a data do pagamento.', erros: { data: 'Informe a data.' } }
  if (entrada.parcelaId && !contrato.parcelas.some((item) => item.id === entrada.parcelaId)) return { ok: false, erro: 'Parcela não encontrada neste contrato.' }
  const saldo = arredondar(contrato.valor - pagoDoContratoServico(contrato))
  if (arredondar(entrada.valor) > saldo + 0.004) {
    return { ok: false, erro: `Este pagamento passa do valor contratado. Saldo a pagar: ${formatarMoeda(Math.max(0, saldo))}.`, erros: { valor: 'Acima do saldo do contrato.' } }
  }
  const pagamento = {
    id: relogio.novoId(), data: entrada.data, valor: arredondar(entrada.valor), parcelaId: entrada.parcelaId || null, observacao: entrada.observacao.trim(),
    anexos: (entrada.anexos ?? []).map((arquivo) => novoAnexo(arquivo, autor, relogio)), criadoEm: relogio.agora(), criadoPorNome: autor.nome,
  }
  return { ok: true, id: pagamento.id, base: trocar(base, { ...contrato, pagamentos: [...contrato.pagamentos, pagamento] }) }
}

export function excluirPagamentoServico(base: BaseDados, autorId: string, contratoId: string, pagamentoId: string): Resultado {
  const achado = achar(base, autorId, contratoId)
  if (falhou(achado)) return achado
  if (!achado.contrato.pagamentos.some((item) => item.id === pagamentoId)) return { ok: false, erro: 'Pagamento não encontrado.' }
  return { ok: true, base: trocar(base, { ...achado.contrato, pagamentos: achado.contrato.pagamentos.filter((item) => item.id !== pagamentoId) }) }
}

export type EntradaGratificacao = { data: string; valor: number; motivo: string; anexos?: ArquivoRevisao[] }

/** Vale também com o contrato já encerrado: é o caso natural, no fim da obra. Não conta no valor contratado nem no saldo. */
export function registrarGratificacao(base: BaseDados, autorId: string, contratoId: string, entrada: EntradaGratificacao, relogio: Relogio): Resultado {
  const achado = achar(base, autorId, contratoId)
  if (falhou(achado)) return achado
  const { contrato, autor } = achado
  const erros: Record<string, string> = {}
  if (!Number.isFinite(entrada.valor) || !(entrada.valor > 0)) erros.valor = 'Informe o valor.'
  if (!dataValida(entrada.data)) erros.data = 'Informe a data.'
  if (!entrada.motivo.trim()) erros.motivo = 'Diga o motivo da gratificação.'
  const primeiro = Object.values(erros)[0]
  if (primeiro) return { ok: false, erro: primeiro, erros }
  const gratificacao = {
    id: relogio.novoId(), data: entrada.data, valor: arredondar(entrada.valor), motivo: entrada.motivo.trim().replace(/\s+/g, ' '),
    anexos: (entrada.anexos ?? []).map((arquivo) => novoAnexo(arquivo, autor, relogio)), criadoEm: relogio.agora(), criadoPorNome: autor.nome,
  }
  return { ok: true, id: gratificacao.id, base: trocar(base, { ...contrato, gratificacoes: [...contrato.gratificacoes, gratificacao] }) }
}

export function excluirGratificacao(base: BaseDados, autorId: string, contratoId: string, gratificacaoId: string): Resultado {
  const achado = achar(base, autorId, contratoId)
  if (falhou(achado)) return achado
  if (!achado.contrato.gratificacoes.some((item) => item.id === gratificacaoId)) return { ok: false, erro: 'Gratificação não encontrada.' }
  return { ok: true, base: trocar(base, { ...achado.contrato, gratificacoes: achado.contrato.gratificacoes.filter((item) => item.id !== gratificacaoId) }) }
}

export function anexarAoContratoServico(base: BaseDados, autorId: string, contratoId: string, arquivos: ArquivoRevisao[], relogio: Relogio): Resultado {
  const achado = achar(base, autorId, contratoId)
  if (falhou(achado)) return achado
  if (arquivos.length === 0) return { ok: false, erro: 'Escolha a foto ou o PDF.' }
  return { ok: true, id: contratoId, base: trocar(base, { ...achado.contrato, anexos: [...achado.contrato.anexos, ...arquivos.map((arquivo) => novoAnexo(arquivo, achado.autor, relogio))] }) }
}

export function removerAnexoDoContratoServico(base: BaseDados, autorId: string, contratoId: string, anexoId: string): Resultado {
  const achado = achar(base, autorId, contratoId)
  if (falhou(achado)) return achado
  if (!achado.contrato.anexos.some((item) => item.id === anexoId)) return { ok: false, erro: 'Anexo não encontrado.' }
  return { ok: true, base: trocar(base, { ...achado.contrato, anexos: achado.contrato.anexos.filter((item) => item.id !== anexoId) }) }
}

export function excluirContratoServico(base: BaseDados, autorId: string, contratoId: string): Resultado {
  const achado = achar(base, autorId, contratoId)
  if (falhou(achado)) return achado
  if (achado.contrato.pagamentos.length > 0 || achado.contrato.gratificacoes.length > 0) {
    return { ok: false, erro: 'Este contrato já tem pagamentos ou gratificações. Exclua antes os lançamentos.' }
  }
  return { ok: true, base: { ...base, contratosServico: base.contratosServico.filter((item) => item.id !== contratoId) } }
}

// ---------------------------------------------------------------- consultas e alertas

export const contratosServicoDaObra = (base: BaseDados, obraId: string): ContratoServico[] =>
  base.contratosServico.filter((item) => item.obraId === obraId).sort((a, b) => a.numero - b.numero)

export const nomeDoContratadoServico = (base: BaseDados, contrato: ContratoServico) => base.pessoas.find((item) => item.id === contrato.pessoaId)?.nome ?? 'Parceiro removido'

export function parcelasDoContratoServico(contrato: ContratoServico, hoje: string): LinhaDeParcela[] {
  return contrato.parcelas.map((parcela) => {
    const pago = arredondar(contrato.pagamentos.filter((item) => item.parcelaId === parcela.id).reduce((soma, item) => soma + item.valor, 0))
    const falta = arredondar(parcela.valor - pago)
    const dias = diasParaOPrazo(parcela.data, hoje)
    const situacao: SituacaoParcela = falta <= 0.004 ? 'paga' : dias < 0 ? 'atrasada' : pago > 0 ? 'parcial' : 'a_pagar'
    return { parcela, pago, falta, situacao, dias }
  })
}

export type ParcelaDeServicoEmAtencao = LinhaDeParcela & { contrato: ContratoServico }

/** Parcelas não pagas, atrasadas ou que vencem em até 3 dias. Só o administrador. */
export function parcelasDeServicoEmAtencao(base: BaseDados, usuarioId: string, hoje: string): ParcelaDeServicoEmAtencao[] {
  if (!podeGerirEquipeTecnica(base, usuarioId)) return []
  const em: ParcelaDeServicoEmAtencao[] = []
  for (const contrato of base.contratosServico) {
    for (const linha of parcelasDoContratoServico(contrato, hoje)) {
      if (linha.situacao !== 'paga' && linha.dias <= DIAS_DE_AVISO_DA_PARCELA_DE_SERVICO) em.push({ ...linha, contrato })
    }
  }
  return em.sort((a, b) => a.dias - b.dias)
}

/** Todas as parcelas da equipe técnica, para a tela de Contas a pagar. Só o administrador. */
export function parcelasDeServicoParaPagar(base: BaseDados, usuarioId: string, hoje: string): ParcelaDeServicoEmAtencao[] {
  if (!podeGerirEquipeTecnica(base, usuarioId)) return []
  return base.contratosServico.flatMap((contrato) => parcelasDoContratoServico(contrato, hoje).map((linha) => ({ ...linha, contrato })))
}

/** Dá a baixa na parcela pelo que falta, na data informada. */
export function darBaixaNaParcelaDeServico(base: BaseDados, autorId: string, contratoId: string, parcelaId: string, data: string, relogio: Relogio): Resultado {
  const contrato = base.contratosServico.find((item) => item.id === contratoId)
  const linha = contrato ? parcelasDoContratoServico(contrato, data).find((item) => item.parcela.id === parcelaId) : undefined
  if (!contrato || !linha) return { ok: false, erro: 'Parcela não encontrada.' }
  if (linha.falta <= 0.004) return { ok: false, erro: 'Esta parcela já está paga.' }
  return registrarPagamentoServico(base, autorId, contratoId, { data, valor: linha.falta, observacao: '', parcelaId }, relogio)
}

/** Desfaz a baixa da parcela: apaga o pagamento ligado a ela, e a parcela volta a ficar em aberto. */
export function desfazerBaixaDaParcelaDeServico(base: BaseDados, autorId: string, contratoId: string, parcelaId: string): Resultado {
  const achado = achar(base, autorId, contratoId)
  if (falhou(achado)) return achado
  const { contrato } = achado
  if (!contrato.pagamentos.some((item) => item.parcelaId === parcelaId)) return { ok: false, erro: 'Esta parcela não tem pagamento ligado a ela. Abra o contrato para ver os pagamentos.' }
  return { ok: true, base: trocar(base, { ...contrato, pagamentos: contrato.pagamentos.filter((item) => item.parcelaId !== parcelaId) }) }
}

export function anexarAoPagamentoServico(base: BaseDados, autorId: string, contratoId: string, pagamentoId: string, arquivos: ArquivoRevisao[], relogio: Relogio): Resultado {
  const achado = achar(base, autorId, contratoId)
  if (falhou(achado)) return achado
  const { contrato, autor } = achado
  if (!contrato.pagamentos.some((item) => item.id === pagamentoId)) return { ok: false, erro: 'Pagamento não encontrado.' }
  if (arquivos.length === 0) return { ok: false, erro: 'Escolha a foto ou o PDF.' }
  const pagamentos = contrato.pagamentos.map((item) => (item.id === pagamentoId ? { ...item, anexos: [...item.anexos, ...arquivos.map((arquivo) => novoAnexo(arquivo, autor, relogio))] } : item))
  return { ok: true, base: trocar(base, { ...contrato, pagamentos }) }
}

/** Contratos sem o contrato assinado anexado. Só o administrador é avisado. */
export const contratosServicoSemAnexo = (base: BaseDados, usuarioId: string): ContratoServico[] =>
  podeGerirEquipeTecnica(base, usuarioId) ? base.contratosServico.filter((item) => item.anexos.length === 0).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm)) : []

/** O que falta pagar de cada contrato da obra (a gratificação fica fora do valor contratado). */
export function saldosDosContratosDeServico(base: BaseDados, obraId: string): { contrato: ContratoServico; categoriaId: string; saldo: number }[] {
  return base.contratosServico.filter((item) => item.obraId === obraId)
    .map((contrato) => ({ contrato, categoriaId: categoriaDaFuncao(contrato.funcao), saldo: arredondar(contrato.valor - contrato.pagamentos.reduce((total, item) => total + item.valor, 0)) }))
    .filter((item) => item.saldo > 0)
}

/** O que a equipe técnica custou, por categoria e mês, para o resumo da obra. Pagamentos pelo mês do pagamento; gratificações pelo mês da data. */
export function lancamentosDaEquipe(base: BaseDados, obraId: string): { categoriaId: string; valor: number; mes: string; nome?: string }[] {
  const lista: { categoriaId: string; valor: number; mes: string; nome?: string }[] = []
  for (const contrato of base.contratosServico.filter((item) => item.obraId === obraId)) {
    for (const pagamento of contrato.pagamentos) lista.push({ categoriaId: categoriaDaFuncao(contrato.funcao), valor: pagamento.valor, mes: pagamento.data.slice(0, 7) })
    // Cada pessoa tem a sua linha de gratificação, separada por função: "Gratificação · Engenheiro Yuri".
    for (const gratificacao of contrato.gratificacoes) {
      lista.push({ categoriaId: `${ID_CATEGORIA_GRATIFICACAO}${SEPARADOR}${contrato.funcao}${SEPARADOR}${contrato.pessoaId}`, valor: gratificacao.valor, mes: gratificacao.data.slice(0, 7), nome: `Gratificação · ${ROTULO_FUNCAO[contrato.funcao]} ${nomeDoContratadoServico(base, contrato)}` })
    }
  }
  return lista
}
