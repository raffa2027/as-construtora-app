import { categoriasDeVendaGerais, ehGrupoDeVenda } from '@/domain/custosDeVenda'
import { chaveDaAtividade } from '@/domain/atividades'
import { empresaQueMovimenta, configuracaoDeVendas, etapasAtivas, nomeDaEmpresa, rotuloDaConta } from '@/domain/empresas'
import { interpretarData } from '@/domain/datas'
import { salvarDespesa } from '@/domain/despesas'
import { anotarGuiaDaVistoria } from '@/domain/vistoriaPaga'
import type { Resultado } from '@/domain/operacoes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { cpfValido, emailValido, formatarCpf, formatarTelefone, soDigitos, telefoneValido } from '@/domain/pessoa'
import {
  ETAPAS_DA_VENDA, type AnexoRecebimento, type ArquivoRevisao, type BaseDados, type ChaveEtapaVenda, type ClienteDaVenda, type LaudoDaUnidade, type MatriculaDaUnidade, type ExtraDoCliente, type ParcelaDoExtra, type Perfil, type Relogio, type Unidade, type Usuario, type VendaUnidade,
} from '@/domain/tipos'

/**
 * Venda de cada apartamento: o laudo da Caixa (vistoria, validade) e a venda em si (reserva, etapas até o dinheiro da Caixa cair).
 * A situação da venda sai das etapas; a do laudo, da validade. Comissão e valor da Caixa são por unidade.
 */

export const MESES_DE_VALIDADE_DO_LAUDO = 6
export const DIAS_DE_AVISO_DO_LAUDO = 30

export const ROTULO_ETAPA: Record<ChaveEtapaVenda | 'pendencia', string> = {
  documentos: 'Documentos reunidos',
  conformidade: 'Enviado à Caixa para conformidade',
  conforme: 'Conforme da Caixa',
  minuta: 'Contrato assinado',
  itbi: 'Guia do ITBI na prefeitura',
  cartorio: 'Registro no cartório',
  reenvio: 'Enviado de novo à Caixa',
  conforme_final: 'Segundo conforme da Caixa',
  ordem_pagamento: 'Ordem de pagamento',
  recebido: 'Dinheiro da Caixa recebido',
  pendencia: 'Pendência (a Caixa pediu ajuste)',
}

/** Nome curto da etapa, para a lista de unidades. */
export const ROTULO_ETAPA_CURTO: Record<ChaveEtapaVenda | 'pendencia', string> = {
  documentos: 'Documentos reunidos', conformidade: 'Na Caixa, aguardando conformidade', conforme: 'Conforme da Caixa', minuta: 'Contrato assinado', itbi: 'ITBI', cartorio: 'Cartório',
  reenvio: 'Reenviado à Caixa', conforme_final: 'Segundo conforme', ordem_pagamento: 'Ordem de pagamento', recebido: 'Dinheiro recebido', pendencia: 'Pendência da Caixa',
}

/** Onde a venda está: "Etapa 4 de 10: Contrato assinado". Sem etapa, diz que ainda não começou o processo. */
export function textoDaEtapaAtual(venda: Pick<VendaUnidade, 'etapas' | 'desistiuEm'> | undefined, ativas: readonly ChaveEtapaVenda[] = ETAPAS_DA_VENDA): string {
  if (!venda || venda.desistiuEm) return ''
  const ultima = venda.etapas[venda.etapas.length - 1]
  if (!ultima) return 'Processo ainda não começou'
  if (ultima.chave === 'pendencia') return ROTULO_ETAPA_CURTO.pendencia
  const feitasNoRoteiro = ativas.filter((chave) => venda.etapas.some((etapa) => etapa.chave === chave) || chave === ultima.chave)
  const posicao = ativas.includes(ultima.chave) ? ativas.indexOf(ultima.chave) + 1 : feitasNoRoteiro.length
  return `Etapa ${posicao} de ${ativas.length}: ${ROTULO_ETAPA_CURTO[ultima.chave]}`
}

export type SituacaoDaVenda = 'livre' | 'reservada' | 'em_andamento' | 'concluida'
export const ROTULO_SITUACAO_VENDA: Record<SituacaoDaVenda, string> = { livre: 'Livre', reservada: 'Reservado', em_andamento: 'Venda em andamento', concluida: 'Venda concluída' }
export const ROTULO_CURTO_DA_SITUACAO: Record<SituacaoDaVenda, string> = { livre: 'Livres', reservada: 'Reservadas', em_andamento: 'Em venda', concluida: 'Concluídas' }

export type SituacaoDoLaudo = 'sem_laudo' | 'valido' | 'vencendo' | 'vencido'
export const ROTULO_SITUACAO_LAUDO: Record<SituacaoDoLaudo, string> = { sem_laudo: 'Sem laudo', valido: 'Laudo válido', vencendo: 'Laudo vencendo', vencido: 'Laudo vencido' }

export const SEM_PERMISSAO_VENDAS = 'Seu perfil não pode lançar vendas desta obra.'
export const SEM_PERMISSAO_VALOR_DA_UNIDADE = 'Só quem cadastra as unidades define o valor de venda do apartamento.'
export const SO_ADMIN_COMISSAO = 'Só o administrador define a comissão do corretor.'

// ---------------------------------------------------------------- permissões

function ator(base: BaseDados, usuarioId: string): { usuario: Usuario; perfil: Perfil } | null {
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  const perfil = usuario ? base.perfis.find((item) => item.id === usuario.perfilId) : undefined
  return usuario && perfil ? { usuario, perfil } : null
}

function permitido(base: BaseDados, usuarioId: string, obraId: string, acao: 'ver' | 'lancar'): { usuario: Usuario; perfil: Perfil } | null {
  const atual = ator(base, usuarioId)
  if (!atual) return null
  if (!pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, 'vendas', acao)) return null
  if (!obrasVisiveis(base, atual.usuario, atual.perfil).some((obra) => obra.id === obraId)) return null
  return atual
}

export const podeVerVendas = (base: BaseDados, usuarioId: string, obraId: string) => permitido(base, usuarioId, obraId, 'ver') !== null
export const podeLancarVendas = (base: BaseDados, usuarioId: string, obraId: string) => permitido(base, usuarioId, obraId, 'lancar') !== null
export const ehAdministrador = (base: Pick<BaseDados, 'usuarios'>, usuarioId: string) => Boolean(base.usuarios.find((item) => item.id === usuarioId)?.administradorGeral)

// ---------------------------------------------------------------- datas

/** Soma meses a uma data aaaa-mm-dd, mantendo o dia (ou o último dia do mês, se não existir). */
export function somarMeses(iso: string, meses: number): string {
  const [ano, mes, dia] = iso.split('-').map(Number) as [number, number, number]
  const alvo = new Date(Date.UTC(ano, mes - 1 + meses, 1))
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate()
  alvo.setUTCDate(Math.min(dia, ultimo))
  return alvo.toISOString().slice(0, 10)
}

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86400000)
}

// ---------------------------------------------------------------- situações

export function situacaoDoLaudo(laudo: Pick<LaudoDaUnidade, 'validadeAte' | 'laudoEm'> | undefined, hoje: string): SituacaoDoLaudo {
  if (!laudo?.laudoEm) return 'sem_laudo'
  if (!laudo.validadeAte) return 'valido'
  if (laudo.validadeAte < hoje) return 'vencido'
  return diasEntre(hoje, laudo.validadeAte) <= DIAS_DE_AVISO_DO_LAUDO ? 'vencendo' : 'valido'
}

/** A venda em curso da unidade: a que não foi desistida. */
export const vendaAtiva = (base: Pick<BaseDados, 'vendasUnidade'>, unidadeId: string): VendaUnidade | undefined =>
  base.vendasUnidade.find((item) => item.unidadeId === unidadeId && !item.desistiuEm)

export const desistenciasDaUnidade = (base: Pick<BaseDados, 'vendasUnidade'>, unidadeId: string): VendaUnidade[] =>
  base.vendasUnidade.filter((item) => item.unidadeId === unidadeId && item.desistiuEm).sort((a, b) => (b.desistiuEm ?? '').localeCompare(a.desistiuEm ?? ''))

export function situacaoDaVenda(venda: Pick<VendaUnidade, 'etapas' | 'desistiuEm' | 'iniciadaEm'> | undefined): SituacaoDaVenda {
  if (!venda || venda.desistiuEm) return 'livre'
  if (venda.etapas.some((etapa) => etapa.chave === 'recebido')) return 'concluida'
  return venda.etapas.length > 0 || venda.iniciadaEm ? 'em_andamento' : 'reservada'
}

/** A próxima etapa do processo, ou null se já está tudo feito. Só conta as etapas que a empresa usa, depois da última já registrada. */
export function proximaEtapa(venda: Pick<VendaUnidade, 'etapas'>, ativas: readonly ChaveEtapaVenda[] = ETAPAS_DA_VENDA): ChaveEtapaVenda | null {
  const feitas = venda.etapas.filter((etapa) => etapa.chave !== 'pendencia')
  const ultimaPosicao = feitas.reduce((maior, etapa) => Math.max(maior, ETAPAS_DA_VENDA.indexOf(etapa.chave as ChaveEtapaVenda)), -1)
  return ativas.find((chave) => ETAPAS_DA_VENDA.indexOf(chave) > ultimaPosicao) ?? null
}

export type LinhaDeVenda = {
  unidade: Unidade
  venda: VendaUnidade | undefined
  laudo: LaudoDaUnidade | undefined
  situacaoVenda: SituacaoDaVenda
  situacaoLaudo: SituacaoDoLaudo
}

const porNumero = (a: Unidade, b: Unidade) => (a.bloco ?? '').localeCompare(b.bloco ?? '', 'pt-BR') || a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true })

export function linhasDeVendas(base: BaseDados, obraId: string, hoje: string): LinhaDeVenda[] {
  return base.unidades.filter((item) => item.obraId === obraId).sort(porNumero).map((unidade) => {
    const venda = vendaAtiva(base, unidade.id)
    const laudo = base.laudosUnidade.find((item) => item.unidadeId === unidade.id)
    return { unidade, venda, laudo, situacaoVenda: situacaoDaVenda(venda), situacaoLaudo: situacaoDoLaudo(laudo, hoje) }
  })
}

export function resumoDeVendas(linhas: LinhaDeVenda[]): Record<SituacaoDaVenda, number> {
  const resumo: Record<SituacaoDaVenda, number> = { livre: 0, reservada: 0, em_andamento: 0, concluida: 0 }
  for (const linha of linhas) resumo[linha.situacaoVenda] += 1
  return resumo
}

/** Comissão da venda: o percentual sobre o que a Caixa paga, mais o extra combinado. */
export function comissaoDaVenda(venda: Pick<VendaUnidade, 'comissaoPercentual' | 'valorCaixa' | 'comissaoExtra'>): { porPercentual: number; extra: number; total: number } {
  const porPercentual = venda.comissaoPercentual && venda.valorCaixa ? Math.round((venda.valorCaixa * venda.comissaoPercentual) / 100 * 100) / 100 : 0
  const extra = venda.comissaoExtra > 0 ? venda.comissaoExtra : 0
  return { porPercentual, extra, total: Math.round((porPercentual + extra) * 100) / 100 }
}

// ---------------------------------------------------------------- laudo

export type EntradaLaudo = {
  vistoriaSolicitadaEm: string
  guiaPagaEm: string
  vistoriaEm: string
  acompanhouNome: string
  /** A validade não é digitada: o app calcula a data do laudo mais seis meses. */
  laudoEm: string
  /** Valor do laudo (opcional). */
  valor?: number | null
  observacao: string
  anexosNovos: ArquivoRevisao[]
}

function novoAnexo(arquivo: ArquivoRevisao, autor: { id: string; nome: string }, relogio: Relogio): AnexoRecebimento {
  return { ...arquivo, id: relogio.novoId(), criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome }
}

export type EntradaMatricula = { numero: string; cartorio: string; anexosNovos: ArquivoRevisao[] }

/** Matrícula do imóvel no cartório. Só o administrador registra; ela é usada no contrato de confissão de dívida. */
export function salvarMatricula(base: BaseDados, autorId: string, unidadeId: string, entrada: EntradaMatricula, relogio: Relogio): Resultado {
  const unidade = base.unidades.find((item) => item.id === unidadeId)
  if (!unidade) return { ok: false, erro: 'Unidade não encontrada.' }
  const autor = base.usuarios.find((item) => item.id === autorId)
  if (!autor?.administradorGeral) return { ok: false, erro: 'Só o administrador registra a matrícula do imóvel.' }
  const numero = entrada.numero.trim()
  const cartorio = entrada.cartorio.trim()
  const erros: Record<string, string> = {}
  if (!numero) erros.matricula = 'Informe o número da matrícula.'
  if (!cartorio) erros.cartorio = 'Informe o cartório de registro de imóveis.'
  if (entrada.anexosNovos.length > 1) erros.anexo = 'A matrícula tem um arquivo só. Escolha um.'
  if (Object.keys(erros).length) return { ok: false, erro: Object.values(erros)[0]!, erros }
  const atual = base.matriculasUnidade.find((item) => item.unidadeId === unidadeId)
  const matricula: MatriculaDaUnidade = {
    id: unidadeId, obraId: unidade.obraId, unidadeId, numero, cartorio,
    // Um arquivo só: o novo substitui o anterior.
    anexos: entrada.anexosNovos.length ? entrada.anexosNovos.map((arquivo) => novoAnexo(arquivo, autor, relogio)) : atual?.anexos.slice(-1) ?? [],
    atualizadoEm: relogio.agora(), atualizadoPorNome: autor.nome,
  }
  return { ok: true, id: unidadeId, base: { ...base, matriculasUnidade: [...base.matriculasUnidade.filter((item) => item.unidadeId !== unidadeId), matricula] } }
}

export function salvarLaudo(base: BaseDados, autorId: string, unidadeId: string, entrada: EntradaLaudo, relogio: Relogio): Resultado {
  const unidade = base.unidades.find((item) => item.id === unidadeId)
  if (!unidade) return { ok: false, erro: 'Unidade não encontrada.' }
  const autor = permitido(base, autorId, unidade.obraId, 'lancar')
  if (!autor) return { ok: false, erro: SEM_PERMISSAO_VENDAS }
  const erros: Record<string, string> = {}
  const data = (texto: string, campo: string): string | null => {
    const valor = interpretarData(texto)
    if (valor === 'invalida') {
      erros[campo] = 'Use dia/mês/ano.'
      return null
    }
    return valor
  }
  const solicitada = data(entrada.vistoriaSolicitadaEm, 'vistoriaSolicitadaEm')
  const guia = data(entrada.guiaPagaEm, 'guiaPagaEm')
  const vistoria = data(entrada.vistoriaEm, 'vistoriaEm')
  const laudoEm = data(entrada.laudoEm, 'laudoEm')
  const depois = (a: string | null, b: string | null, campo: string, texto: string) => { if (a && b && b < a && !erros[campo]) erros[campo] = texto }
  depois(solicitada, guia, 'guiaPagaEm', 'O pagamento da guia não pode ser antes do pedido.')
  depois(guia ?? solicitada, vistoria, 'vistoriaEm', 'A vistoria não pode ser antes do pedido ou do pagamento.')
  depois(vistoria ?? guia ?? solicitada, laudoEm, 'laudoEm', 'O laudo não pode ser antes da vistoria.')
  if (Object.keys(erros).length) return { ok: false, erro: 'Revise as datas do laudo.', erros }
  const valor = entrada.valor ?? null
  if (valor !== null && !(Number.isFinite(valor) && valor > 0)) return { ok: false, erro: 'O valor da avaliação precisa ser maior que zero.', erros: { valorLaudo: 'Informe o valor.' } }
  const validadeAte = laudoEm ? somarMeses(laudoEm, MESES_DE_VALIDADE_DO_LAUDO) : null
  const atual = base.laudosUnidade.find((item) => item.unidadeId === unidadeId)
  const laudo: LaudoDaUnidade = {
    id: unidadeId, obraId: unidade.obraId, unidadeId,
    vistoriaSolicitadaEm: solicitada, guiaPagaEm: guia, vistoriaEm: vistoria, acompanhouNome: entrada.acompanhouNome.trim(),
    laudoEm, validadeAte, valor: valor === null ? null : Math.round(valor * 100) / 100, observacao: entrada.observacao.trim(),
    anexos: [...(atual?.anexos ?? []), ...entrada.anexosNovos.map((arquivo) => novoAnexo(arquivo, autor.usuario, relogio))],
    atualizadoEm: relogio.agora(), atualizadoPorNome: autor.usuario.nome,
  }
  return { ok: true, id: unidadeId, base: { ...base, laudosUnidade: [...base.laudosUnidade.filter((item) => item.unidadeId !== unidadeId), laudo] } }
}

/**
 * O valor de venda do apartamento é da unidade: existe antes de qualquer reserva e vale para a venda. Quem cadastra as unidades define.
 * Só muda enquanto a venda não foi concluída.
 */
export function definirValorDaUnidade(base: BaseDados, autorId: string, unidadeId: string, valor: number | null): Resultado {
  const unidade = base.unidades.find((item) => item.id === unidadeId)
  if (!unidade) return { ok: false, erro: 'Unidade não encontrada.' }
  const atual = ator(base, autorId)
  if (!atual || !pode(atual.usuario, atual.perfil, base.overridesPermissao, base.revogacoesDocumento, 'unidades', 'lancar') || !obrasVisiveis(base, atual.usuario, atual.perfil).some((obra) => obra.id === unidade.obraId)) {
    return { ok: false, erro: SEM_PERMISSAO_VALOR_DA_UNIDADE }
  }
  if (situacaoDaVenda(vendaAtiva(base, unidadeId)) === 'concluida') return { ok: false, erro: 'A venda já foi concluída: o valor não muda mais.' }
  if (valor === null || !(Number.isFinite(valor) && valor > 0)) return { ok: false, erro: 'Informe o valor de venda, maior que zero.', erros: { valorUnidade: 'Informe o valor.' } }
  const arredondado = Math.round(valor * 100) / 100
  return { ok: true, id: unidadeId, base: { ...base, unidades: base.unidades.map((item) => (item.id === unidadeId ? { ...item, valorPedido: arredondado } : item)) } }
}

// ---------------------------------------------------------------- venda

function trocarVenda(base: BaseDados, venda: VendaUnidade): BaseDados {
  return { ...base, vendasUnidade: base.vendasUnidade.map((item) => (item.id === venda.id ? venda : item)) }
}

function vendaEditavel(base: BaseDados, autorId: string, vendaId: string): { venda: VendaUnidade; autor: { usuario: Usuario; perfil: Perfil } } | string {
  const venda = base.vendasUnidade.find((item) => item.id === vendaId)
  if (!venda) return 'Venda não encontrada.'
  const autor = permitido(base, autorId, venda.obraId, 'lancar')
  if (!autor) return SEM_PERMISSAO_VENDAS
  if (venda.desistiuEm) return 'Esta venda foi desfeita: o cliente desistiu.'
  return { venda, autor }
}

export type EntradaReserva = { corretorId: string | null; interessado: string; observacao: string }

export function reservarUnidade(base: BaseDados, autorId: string, unidadeId: string, entrada: EntradaReserva, relogio: Relogio): Resultado {
  const unidade = base.unidades.find((item) => item.id === unidadeId)
  if (!unidade) return { ok: false, erro: 'Unidade não encontrada.' }
  const autor = permitido(base, autorId, unidade.obraId, 'lancar')
  if (!autor) return { ok: false, erro: SEM_PERMISSAO_VENDAS }
  if (vendaAtiva(base, unidadeId)) return { ok: false, erro: 'Esta unidade já está reservada ou em venda.' }
  const erros: Record<string, string> = {}
  const corretor = entrada.corretorId ? base.pessoas.find((item) => item.id === entrada.corretorId && item.papeis.includes('CORRETOR')) : undefined
  if (!corretor) erros.corretorId = 'Escolha o corretor.'
  if (!entrada.interessado.trim()) erros.interessado = 'Informe o nome do interessado.'
  if (Object.keys(erros).length) return { ok: false, erro: 'Revise a reserva.', erros }
  const venda: VendaUnidade = {
    id: relogio.novoId(), obraId: unidade.obraId, unidadeId, corretorId: corretor!.id, interessado: entrada.interessado.trim().replace(/\s+/g, ' '),
    reservadaEm: relogio.agora().slice(0, 10), reservada: true, observacao: entrada.observacao.trim(), cliente: null, etapas: [], valorCaixa: null, recebidoEm: null,
    comissaoPercentual: corretor!.comissaoPercentual ?? null, comissaoExtra: 0, motivoDoExtra: '', anexos: [],
    criadoEm: relogio.agora(), criadoPorId: autor.usuario.id, criadoPorNome: autor.usuario.nome,
  }
  return { ok: true, id: venda.id, base: { ...base, vendasUnidade: [...base.vendasUnidade, venda] } }
}

export type EntradaInicioDaVenda = { corretorId: string | null; interessado: string; observacao: string }

/**
 * Começa o fluxo da venda. A reserva é só uma informação: dá para começar com a unidade reservada ou sem reserva nenhuma.
 * Sem reserva, é preciso dizer o corretor (a comissão é dele); o nome do comprador pode ficar para o cadastro do cliente.
 */
export function iniciarVenda(base: BaseDados, autorId: string, unidadeId: string, entrada: EntradaInicioDaVenda, relogio: Relogio): Resultado {
  const unidade = base.unidades.find((item) => item.id === unidadeId)
  if (!unidade) return { ok: false, erro: 'Unidade não encontrada.' }
  const autor = permitido(base, autorId, unidade.obraId, 'lancar')
  if (!autor) return { ok: false, erro: SEM_PERMISSAO_VENDAS }
  if (finalizado(base, unidade.obraId)) return { ok: false, erro: FINALIZADO }
  const existente = vendaAtiva(base, unidadeId)
  if (existente) {
    if (situacaoDaVenda(existente) !== 'reservada') return { ok: false, erro: 'A venda desta unidade já começou.' }
    return { ok: true, id: existente.id, base: trocarVenda(base, { ...existente, iniciadaEm: relogio.agora().slice(0, 10) }) }
  }
  // Vários corretores vendem: o corretor pode ser definido depois, antes de gerar a conta da comissão.
  const corretor = entrada.corretorId ? base.pessoas.find((item) => item.id === entrada.corretorId && item.papeis.includes('CORRETOR')) : undefined
  if (entrada.corretorId && !corretor) return { ok: false, erro: 'Escolha um corretor da lista.', erros: { corretorId: 'Escolha um corretor da lista.' } }
  const dia = relogio.agora().slice(0, 10)
  const venda: VendaUnidade = {
    id: relogio.novoId(), obraId: unidade.obraId, unidadeId, corretorId: corretor?.id ?? null, interessado: entrada.interessado.trim().replace(/\s+/g, ' '),
    reservadaEm: dia, reservada: false, iniciadaEm: dia, observacao: entrada.observacao.trim(), cliente: null, etapas: [],
    valorCaixa: null, recebidoEm: null,
    comissaoPercentual: corretor?.comissaoPercentual ?? null, comissaoExtra: 0, motivoDoExtra: '', anexos: [],
    criadoEm: relogio.agora(), criadoPorId: autor.usuario.id, criadoPorNome: autor.usuario.nome,
  }
  return { ok: true, id: venda.id, base: { ...base, vendasUnidade: [...base.vendasUnidade, venda] } }
}

/** Define (ou troca) o corretor da venda. O percentual passa a ser o do cadastro dele. Não muda depois que a conta da comissão foi gerada. */
export function definirCorretorDaVenda(base: BaseDados, autorId: string, vendaId: string, corretorId: string | null): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  const { venda } = achada
  if (venda.comissaoDespesaId && base.despesas.some((item) => item.id === venda.comissaoDespesaId)) return { ok: false, erro: 'A conta da comissão já foi gerada: o corretor não muda mais.' }
  if (situacaoDaVenda(venda) === 'concluida' && !ehAdministrador(base, autorId)) return { ok: false, erro: 'Com a venda concluída, só o administrador muda o corretor.' }
  const corretor = corretorId ? base.pessoas.find((item) => item.id === corretorId && item.papeis.includes('CORRETOR')) : undefined
  if (!corretor) return { ok: false, erro: 'Escolha o corretor.', erros: { corretorId: 'Escolha o corretor.' } }
  return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, corretorId: corretor.id, comissaoPercentual: corretor.comissaoPercentual ?? null }) }
}

export type EntradaEtapa = { chave: ChaveEtapaVenda | 'pendencia'; data: string; observacao: string; /** Na minuta: os dados do comprador, que vêm no próprio contrato. Obrigatórios se a venda ainda não tem cliente. */ cliente?: EntradaCliente; /** Na minuta: o segundo comprador, se houver. */ segundoComprador?: EntradaCliente | null
  /** Na minuta: o valor que a Caixa vai pagar, conforme o contrato. Obrigatório se a venda ainda não tem valor da Caixa. */
  valorCaixa?: number | null
  /** No recebimento: a conta da empresa onde o dinheiro caiu e o comprovante, ambos opcionais. */
  contaId?: string | null
  comprovante?: ArquivoRevisao[] }

export function registrarEtapa(base: BaseDados, autorId: string, vendaId: string, entrada: EntradaEtapa, relogio: Relogio): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  const { venda, autor } = achada
  if (situacaoDaVenda(venda) === 'concluida') return { ok: false, erro: 'Esta venda já foi concluída.' }
  const data = interpretarData(entrada.data)
  if (data === 'invalida' || data === null) return { ok: false, erro: 'Informe a data (dia/mês/ano).', erros: { data: 'Informe a data.' } }
  let clienteDaMinuta: ClienteDaVenda | null = null
  let segundoDaMinuta: ClienteDaVenda | null = null
  let valorDaMinuta: number | null = null
  if (entrada.chave === 'pendencia') {
    if (!entrada.observacao.trim()) return { ok: false, erro: 'Conte o que a Caixa pediu.', erros: { observacao: 'Conte o que foi pedido.' } }
  } else {
    const proxima = proximaEtapa(venda, etapasAtivas(base))
    if (entrada.chave !== proxima) return { ok: false, erro: proxima ? `A próxima etapa é "${ROTULO_ETAPA[proxima]}".` : 'Todas as etapas já foram registradas.' }
    if (entrada.chave === 'minuta') {
      const informado = entrada.valorCaixa ?? venda.valorCaixa
      if (!(typeof informado === 'number' && Number.isFinite(informado) && informado > 0)) return { ok: false, erro: 'Informe o valor que a Caixa vai pagar, conforme o contrato.', erros: { valorCaixa: 'Informe o valor da Caixa.' } }
      valorDaMinuta = Math.round(informado * 100) / 100
    }
    if (entrada.chave === 'minuta' && !venda.cliente) {
      if (!entrada.cliente) return { ok: false, erro: 'Preencha os dados do comprador (nome, CPF e telefone) para registrar o contrato assinado.', erros: { nome: 'Informe o comprador.' } }
      const conferido = conferirCliente(entrada.cliente)
      if ('erros' in conferido) return { ok: false, erro: 'Revise os dados do comprador.', erros: conferido.erros }
      clienteDaMinuta = conferido.cliente
      if (entrada.segundoComprador) {
        const segundo = conferirCliente(entrada.segundoComprador, 'segundo.')
        if ('erros' in segundo) return { ok: false, erro: 'Revise os dados do segundo comprador.', erros: segundo.erros }
        if (segundo.cliente.cpf === conferido.cliente.cpf) return { ok: false, erro: 'Os dois compradores têm o mesmo CPF.', erros: { 'segundo.cpf': 'Este CPF já é do primeiro comprador.' } }
        segundoDaMinuta = segundo.cliente
      }
    }
    if (entrada.chave === 'recebido' && !(venda.valorCaixa && venda.valorCaixa > 0)) return { ok: false, erro: 'Informe o valor que a Caixa vai pagar por esta unidade.', erros: { valorCaixa: 'Informe o valor da Caixa.' } }
  }
  let recebimento: Partial<VendaUnidade> = {}
  if (entrada.chave === 'recebido') {
    const falta = documentosQueFaltam(base, venda.unidadeId)
    if (falta) return { ok: false, erro: falta }
    const dadosDaConta = contaDoRecebimento(base, venda, entrada.contaId ?? null)
    if (typeof dadosDaConta === 'string') return { ok: false, erro: dadosDaConta, erros: { contaId: dadosDaConta } }
    recebimento = { ...dadosDaConta, anexos: [...venda.anexos, ...(entrada.comprovante ?? []).map((arquivo) => novoAnexo({ ...arquivo, tipoDoc: 'Comprovante de recebimento' }, autor.usuario, relogio))] }
  }
  const etapa = { id: relogio.novoId(), chave: entrada.chave, data, porId: autor.usuario.id, porNome: autor.usuario.nome, observacao: entrada.observacao.trim() }
  const nova: VendaUnidade = { ...venda, ...(clienteDaMinuta ? { cliente: clienteDaMinuta } : {}), ...(segundoDaMinuta ? { segundoComprador: segundoDaMinuta } : {}), ...(valorDaMinuta !== null ? { valorCaixa: valorDaMinuta } : {}), etapas: [...venda.etapas, etapa], iniciadaEm: venda.iniciadaEm ?? data, ...(entrada.chave === 'recebido' ? { recebidoEm: data, ...recebimento } : {}) }
  return { ok: true, id: venda.id, base: trocarVenda(base, nova) }
}

/** A conta, da empresa que recebe pela obra (na filial do RET, a matriz), onde o dinheiro caiu. Vazia (sem conta) é aceito; conta que não é da empresa da obra, não. */
/** A venda só é concluída com o laudo e a matrícula do apartamento registrados. */
export function documentosQueFaltam(base: Pick<BaseDados, 'laudosUnidade' | 'matriculasUnidade'>, unidadeId: string): string | null {
  const faltas = [
    base.laudosUnidade.some((item) => item.unidadeId === unidadeId && item.laudoEm) ? null : 'o laudo',
    base.matriculasUnidade.some((item) => item.unidadeId === unidadeId && item.numero) ? null : 'a matrícula (registro)',
  ].filter(Boolean)
  return faltas.length ? `Falta ${faltas.join(' e ')} deste apartamento. Registre na aba Imóvel para concluir a venda.` : null
}

const FINALIZADO = 'Empreendimento finalizado: reabra-o para mudar as vendas.'
const finalizado = (base: BaseDados, obraId: string) => base.obras.find((item) => item.id === obraId)?.status === 'EMPREENDIMENTO FINALIZADO'

function contaDoRecebimento(base: BaseDados, venda: VendaUnidade, contaId: string | null): Pick<VendaUnidade, 'recebidoContaId' | 'recebidoConta'> | string {
  if (!contaId) return { recebidoContaId: null, recebidoConta: '' }
  const obra = base.obras.find((item) => item.id === venda.obraId)
  const empresa = empresaQueMovimenta(base, obra)
  const conta = empresa?.contas.find((item) => item.id === contaId)
  if (!empresa || !conta) return 'Escolha uma conta da empresa responsável por esta obra.'
  return { recebidoContaId: conta.id, recebidoConta: `${empresa.razaoSocial} · ${rotuloDaConta(conta)}` }
}

/** Depois da venda concluída, o administrador completa a conta que recebeu e o comprovante. */
export function completarRecebimentoDaCaixa(base: BaseDados, autorId: string, vendaId: string, contaId: string | null, comprovante: ArquivoRevisao[], relogio: Relogio): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  if (!ehAdministrador(base, autorId)) return { ok: false, erro: 'Só o administrador completa o recebimento.' }
  const { venda, autor } = achada
  if (situacaoDaVenda(venda) !== 'concluida') return { ok: false, erro: 'O dinheiro da Caixa ainda não foi registrado como recebido.' }
  const conta = contaDoRecebimento(base, venda, contaId)
  if (typeof conta === 'string') return { ok: false, erro: conta, erros: { contaId: conta } }
  const anexos = [...venda.anexos, ...comprovante.map((arquivo) => novoAnexo({ ...arquivo, tipoDoc: 'Comprovante de recebimento' }, autor.usuario, relogio))]
  return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, ...conta, anexos }) }
}

export type SituacaoDoRecebimento = 'a_receber' | 'atrasada' | 'recebida'
export type ContaAReceber = {
  id: string
  vendaId: string
  unidadeId: string
  obraId: string
  obra: string
  unidade: string
  tipo: 'caixa' | 'parcela'
  descricao: string
  /** aaaa-mm-dd. O dinheiro da Caixa não tem data combinada. */
  vencimento: string | null
  valor: number
  situacao: SituacaoDoRecebimento
  recebidoEm: string | null
  conta: string
}

export function tituloDaUnidade(unidade: Pick<Unidade, 'numero' | 'bloco'>): string {
  return `Apto ${unidade.numero}${unidade.bloco ? ` · bloco ${unidade.bloco}` : ''}`
}

/** O que a empresa tem a receber das vendas: o valor da Caixa e as parcelas do valor extra. Vendas só reservadas e desistências ficam de fora. */
export function contasAReceber(base: BaseDados, hoje: string): ContaAReceber[] {
  const lista: ContaAReceber[] = []
  for (const venda of base.vendasUnidade) {
    if (venda.desistiuEm || situacaoDaVenda(venda) === 'reservada') continue
    const unidade = base.unidades.find((item) => item.id === venda.unidadeId)
    const obra = base.obras.find((item) => item.id === venda.obraId)
    if (!unidade || !obra) continue
    const comum = { vendaId: venda.id, unidadeId: unidade.id, obraId: obra.id, obra: obra.nome, unidade: tituloDaUnidade(unidade) }
    // O valor da Caixa só vira previsão a receber quando o contrato é assinado e o valor é confirmado.
    if (venda.valorCaixa && venda.valorCaixa > 0 && venda.etapas.some((etapa) => etapa.chave === 'minuta')) {
      lista.push({ ...comum, id: `${venda.id}-caixa`, tipo: 'caixa', descricao: 'Valor da Caixa', vencimento: null, valor: venda.valorCaixa, situacao: venda.recebidoEm ? 'recebida' : 'a_receber', recebidoEm: venda.recebidoEm, conta: venda.recebidoConta ?? '' })
    }
    for (const parcela of venda.extraDoCliente?.parcelas ?? []) {
      if (parcela.baixa) continue
      const recebida = Boolean(parcela.recebidaEm)
      lista.push({ ...comum, id: `${venda.id}-${parcela.id}`, tipo: 'parcela', descricao: `Valor extra · parcela ${parcela.numero}`, vencimento: parcela.vencimento, valor: parcela.valor, situacao: recebida ? 'recebida' : parcela.vencimento < hoje ? 'atrasada' : 'a_receber', recebidoEm: parcela.recebidaEm ?? null, conta: '' })
    }
  }
  return lista
}

export type OpcoesDeDesfazer = {
  /** Obrigatório ao desfazer o recebimento: por que foi desfeito. */
  motivo?: string
  /** Com a conta da comissão já gerada: cancelar a conta, ou mantê-la marcada como pagamento antes do depósito da Caixa. */
  comissao?: 'cancelar' | 'adiantamento'
}

/** Só o administrador desfaz a última etapa, quando foi marcada por engano. */
export function desfazerUltimaEtapa(base: BaseDados, autorId: string, vendaId: string, opcoes: OpcoesDeDesfazer = {}, relogio?: Relogio): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  if (!ehAdministrador(base, autorId)) return { ok: false, erro: 'Só o administrador desfaz uma etapa já registrada.' }
  const { venda, autor } = achada
  if (finalizado(base, venda.obraId)) return { ok: false, erro: FINALIZADO }
  if (venda.etapas.length === 0) return { ok: false, erro: 'Não há etapa para desfazer.' }
  const ultima = venda.etapas[venda.etapas.length - 1]!
  if (ultima.chave !== 'recebido') {
    return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, etapas: venda.etapas.slice(0, -1) }) }
  }
  const motivo = (opcoes.motivo ?? '').trim()
  if (motivo.length < 3) return { ok: false, erro: 'Diga por que o recebimento está sendo desfeito.', erros: { motivo: 'Informe o motivo.' } }
  const conta = venda.comissaoDespesaId ? base.despesas.find((item) => item.id === venda.comissaoDespesaId) : undefined
  if (conta && !opcoes.comissao) return { ok: false, erro: 'A comissão já tem conta gerada. Escolha o que fazer com ela.', erros: { comissao: 'Escolha o que fazer com a comissão.' } }
  const registro = { chave: 'recebido', em: (relogio?.agora() ?? new Date().toISOString()).slice(0, 10), porNome: autor.usuario.nome, motivo, ...(conta ? { comissao: opcoes.comissao === 'cancelar' ? ('cancelada' as const) : ('adiantamento' as const) } : {}) }
  const { comissaoDespesaId: _conta, comissaoAdiantada: _adiantada, ...semComissao } = venda
  const limpa: VendaUnidade = { ...venda, etapas: venda.etapas.slice(0, -1), recebidoEm: null, recebidoContaId: null, recebidoConta: '', etapasDesfeitas: [...(venda.etapasDesfeitas ?? []), registro] }
  if (!conta) return { ok: true, id: venda.id, base: trocarVenda(base, limpa) }
  if (opcoes.comissao === 'cancelar') {
    const sem: VendaUnidade = { ...semComissao, etapas: limpa.etapas, recebidoEm: null, recebidoContaId: null, recebidoConta: '', etapasDesfeitas: limpa.etapasDesfeitas }
    return { ok: true, id: venda.id, base: trocarVenda({ ...base, despesas: base.despesas.filter((item) => item.id !== conta.id) }, sem) }
  }
  // Mantém a conta, agora como pagamento antes do depósito da Caixa, que vai se repetir.
  const marcada = conta.descricao.includes(AVISO_ADIANTAMENTO) ? conta.descricao : `${conta.descricao} · ${AVISO_ADIANTAMENTO}`
  const observacao = conta.observacao.includes(AVISO_ADIANTAMENTO) ? conta.observacao : [conta.observacao, AVISO_ADIANTAMENTO].filter(Boolean).join(' · ')
  const despesas = base.despesas.map((item) => (item.id === conta.id ? { ...item, descricao: marcada, observacao } : item))
  return { ok: true, id: venda.id, base: trocarVenda({ ...base, despesas }, { ...limpa, comissaoAdiantada: true }) }
}

export type EntradaCliente = { nome: string; cpf: string; telefone: string; email: string; nacionalidade?: string; estadoCivil?: string; profissao?: string; identidade?: string; endereco?: string }

/** Os compradores da venda: o principal e, se houver, o segundo. No máximo dois. */
export const compradoresDaVenda = (venda: Pick<VendaUnidade, 'cliente' | 'segundoComprador'>): ClienteDaVenda[] => [venda.cliente, venda.segundoComprador ?? null].filter((item): item is ClienteDaVenda => Boolean(item))

/** Corrige os dados do comprador. O cadastro inicial acontece junto com o contrato assinado, que já traz os dados dele. */
/** Corrige os dados dos compradores. `segundo`: dados do segundo comprador, null para tirar, ou fora para não mexer. */
export function salvarClienteDaVenda(base: BaseDados, autorId: string, vendaId: string, entrada: EntradaCliente, segundo?: EntradaCliente | null): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  const { venda } = achada
  const conferido = conferirCliente(entrada)
  if ('erros' in conferido) return { ok: false, erro: 'Revise o cadastro do cliente.', erros: conferido.erros }
  if (segundo !== undefined) {
    if (segundo === null) return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, cliente: conferido.cliente, segundoComprador: null }) }
    const outro = conferirCliente(segundo, 'segundo.')
    if ('erros' in outro) return { ok: false, erro: 'Revise os dados do segundo comprador.', erros: outro.erros }
    if (outro.cliente.cpf === conferido.cliente.cpf) return { ok: false, erro: 'Os dois compradores têm o mesmo CPF.', erros: { 'segundo.cpf': 'Este CPF já é do primeiro comprador.' } }
    return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, cliente: conferido.cliente, segundoComprador: outro.cliente }) }
  }
  return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, cliente: conferido.cliente }) }
}

function conferirCliente(entrada: EntradaCliente, prefixo = ''): { cliente: ClienteDaVenda } | { erros: Record<string, string> } {
  const erros: Record<string, string> = {}
  if (!entrada.nome.trim()) erros[`${prefixo}nome`] = 'Informe o nome.'
  if (!entrada.cpf.trim()) erros[`${prefixo}cpf`] = 'Informe o CPF.'
  else if (!cpfValido(entrada.cpf)) erros[`${prefixo}cpf`] = 'CPF inválido.'
  if (!entrada.telefone.trim()) erros[`${prefixo}telefone`] = 'Informe o telefone.'
  else if (!telefoneValido(entrada.telefone)) erros[`${prefixo}telefone`] = 'Telefone inválido. Use DDD e 8 ou 9 dígitos.'
  if (entrada.email.trim() && !emailValido(entrada.email)) erros[`${prefixo}email`] = 'E-mail inválido.'
  if (Object.keys(erros).length) return { erros }
  const limpo = (texto?: string) => (texto ?? '').trim().replace(/\s+/g, ' ')
  return {
    cliente: {
      nome: entrada.nome.trim(), cpf: soDigitos(entrada.cpf), telefone: formatarTelefone(entrada.telefone), email: entrada.email.trim(),
      nacionalidade: limpo(entrada.nacionalidade), estadoCivil: limpo(entrada.estadoCivil), profissao: limpo(entrada.profissao), identidade: limpo(entrada.identidade), endereco: limpo(entrada.endereco),
    },
  }
}

export const cpfDoCliente = (cliente: Pick<ClienteDaVenda, 'cpf'>) => formatarCpf(cliente.cpf)

export function definirValorDaCaixa(base: BaseDados, autorId: string, vendaId: string, valor: number | null): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  const { venda } = achada
  if (situacaoDaVenda(venda) === 'concluida') return { ok: false, erro: 'Esta venda já foi concluída.' }
  if (valor === null || !(Number.isFinite(valor) && valor > 0)) return { ok: false, erro: 'Informe o valor que a Caixa vai pagar, maior que zero.', erros: { valorCaixa: 'Informe o valor.' } }
  return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, valorCaixa: Math.round(valor * 100) / 100 }) }
}

export type EntradaComissao = { percentual: number | null; extra: number; motivoDoExtra: string }

/** Só o administrador mexe na comissão. O extra é sempre um acréscimo e pede o motivo. */
export function definirComissaoDaVenda(base: BaseDados, autorId: string, vendaId: string, entrada: EntradaComissao): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  if (!ehAdministrador(base, autorId)) return { ok: false, erro: SO_ADMIN_COMISSAO }
  const erros: Record<string, string> = {}
  if (entrada.percentual !== null && !(entrada.percentual >= 0 && entrada.percentual <= 100)) erros.percentual = 'Informe de 0 a 100.'
  if (!(entrada.extra >= 0)) erros.extra = 'O extra é um valor a mais: zero ou maior.'
  if (entrada.extra > 0 && !entrada.motivoDoExtra.trim()) erros.motivoDoExtra = 'Conte o motivo do extra.'
  if (Object.keys(erros).length) return { ok: false, erro: 'Revise a comissão.', erros }
  const { venda } = achada
  if (venda.comissaoDespesaId && base.despesas.some((item) => item.id === venda.comissaoDespesaId)) return { ok: false, erro: 'A conta da comissão já foi gerada: a comissão não muda mais.' }
  return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, comissaoPercentual: entrada.percentual, comissaoExtra: Math.round(entrada.extra * 100) / 100, motivoDoExtra: entrada.extra > 0 ? entrada.motivoDoExtra.trim() : '' }) }
}

export function anexarNaVenda(base: BaseDados, autorId: string, vendaId: string, arquivos: ArquivoRevisao[], relogio: Relogio, tipo = 'Outros'): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  if (arquivos.length === 0) return { ok: false, erro: 'Escolha o arquivo.' }
  if (!(TIPOS_DE_DOCUMENTO_DA_VENDA as readonly string[]).includes(tipo)) return { ok: false, erro: 'Escolha o tipo do documento.' }
  const { venda, autor } = achada
  return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, anexos: [...venda.anexos, ...arquivos.map((arquivo) => novoAnexo({ ...arquivo, tipoDoc: tipo }, autor.usuario, relogio))] }) }
}

/** O cliente desistiu: a venda fica no histórico e a unidade volta a ficar livre. Não vale para venda já concluída. */
export function desistirDaVenda(base: BaseDados, autorId: string, vendaId: string, motivo: string, relogio: Relogio): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  const { venda } = achada
  if (situacaoDaVenda(venda) === 'concluida') return { ok: false, erro: 'Uma venda concluída não pode ser desfeita por aqui.' }
  return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, desistiuEm: relogio.agora().slice(0, 10), motivoDaDesistencia: motivo.trim() }) }
}

// ---------------------------------------------------------------- alertas

/** Laudos perto de vencer ou vencidos, de unidades cuja venda ainda não terminou, nas obras em que a pessoa vê vendas. */
export function laudosParaAvisar(base: BaseDados, usuarioId: string, hoje: string): { unidade: Unidade; laudo: LaudoDaUnidade; situacao: 'vencendo' | 'vencido' }[] {
  const lista: { unidade: Unidade; laudo: LaudoDaUnidade; situacao: 'vencendo' | 'vencido' }[] = []
  for (const laudo of base.laudosUnidade) {
    const unidade = base.unidades.find((item) => item.id === laudo.unidadeId)
    if (!unidade || !podeVerVendas(base, usuarioId, laudo.obraId)) continue
    if (situacaoDaVenda(vendaAtiva(base, unidade.id)) === 'concluida') continue
    const situacao = situacaoDoLaudo(laudo, hoje)
    if (situacao === 'vencendo' || situacao === 'vencido') lista.push({ unidade, laudo, situacao })
  }
  return lista.sort((a, b) => (a.laudo.validadeAte ?? '').localeCompare(b.laudo.validadeAte ?? ''))
}

// ---------------------------------------------------------------- custos da venda

export const CATEGORIA_DA_COMISSAO = 'Comissão do corretor'
export const SEM_CATEGORIAS_DE_VENDAS = 'Faltam as categorias de Vendas. O administrador cria em Categorias de despesa, no botão "Incluir os grupos de Vendas e Terreno".'

/** Categorias dos grupos de venda ("Vendas" ou "Custos de vendas"), sem as inativas. */
function categoriasDosGruposDeVenda(base: BaseDados) {
  const grupos = new Set(base.gruposDespesa.filter(ehGrupoDeVenda).map((item) => item.id))
  return base.categoriasDespesa.filter((item) => grupos.has(item.grupoId) && !item.inativo)
}

/** Tipos que se lançam como custo da unidade. A comissão tem botão próprio; publicidade e estande são da obra toda. */
export function categoriasDeCustoDaVenda(base: BaseDados): { id: string; nome: string }[] {
  const nomes = new Set<string>()
  return categoriasDosGruposDeVenda(base)
    .filter((item) => {
      const chave = chaveDaAtividade(item.nome)
      if (item.automatica || /comiss|corretagem|publicidade|estande/i.test(chave) || nomes.has(chave)) return false
      nomes.add(chave)
      return true
    })
    .map((item) => ({ id: item.id, nome: item.nome }))
}

/** Onde cai a conta da comissão: a categoria de fábrica ou, na lista do cliente novo, "Comissões" ou "Corretagem". */
function categoriaDaComissao(base: BaseDados) {
  const com = (lista: BaseDados['categoriasDespesa'], nome: string) => lista.find((item) => chaveDaAtividade(item.nome) === chaveDaAtividade(nome))
  const deVenda = categoriasDosGruposDeVenda(base)
  return com(base.categoriasDespesa, CATEGORIA_DA_COMISSAO) ?? com(deVenda, 'Comissões') ?? com(deVenda, 'Corretagem')
}

export const custosDaUnidade = (base: Pick<BaseDados, 'despesas'>, unidadeId: string) =>
  base.despesas.filter((item) => item.unidadeId === unidadeId).sort((a, b) => (a.vencimento ?? a.data).localeCompare(b.vencimento ?? b.data))

export const totalDeCustosDaUnidade = (base: Pick<BaseDados, 'despesas'>, unidadeId: string) =>
  Math.round(custosDaUnidade(base, unidadeId).reduce((soma, item) => soma + item.valor, 0) * 100) / 100

export const CONTRATO_DA_CAIXA = 'Contrato da Caixa (assinado)'

/** Anexos antigos foram gravados como "Minuta". */
const nomeDoTipoDeDocumento = (tipo: string) => (tipo === 'Minuta' ? CONTRATO_DA_CAIXA : tipo)

export const TIPOS_DE_DOCUMENTO_DA_VENDA = [CONTRATO_DA_CAIXA, 'Contrato de confissão de dívida (assinado)', 'Promissórias (assinadas)', 'Documentos do comprador', 'Escritura e registro', 'Comprovante de recebimento', 'Outros'] as const

/** Custo de venda. "Já paguei" (só o administrador) entra como despesa paga, sem conta a pagar futura. Guia e comprovante são opcionais. */
export type EntradaCustoDaVenda = {
  categoriaId: string; valor: number; detalhe: string
  /** Vencimento, quando é conta a pagar. */
  vencimento: string
  /** O administrador precisa dizer: true já pagou, false ainda vai pagar. Sem resposta (null), não lança. Quem não é administrador só lança conta a pagar. */
  jaPago?: boolean | null; dataPagamento?: string
  /** Guia ou boleto (opcional). */
  guia: ArquivoRevisao[]
  /** Comprovante do pagamento, por exemplo o print (opcional). */
  comprovante: ArquivoRevisao[]
}

/** Custo de venda de um apartamento ou, com `{ obraId }`, da obra toda. Pago ou a pagar; guia e comprovante são opcionais. */
export function lancarCustoDaVenda(base: BaseDados, autorId: string, alvo: string | { obraId: string }, entrada: EntradaCustoDaVenda, relogio: Relogio): Resultado {
  const unidade = typeof alvo === 'string' ? base.unidades.find((item) => item.id === alvo) : null
  if (typeof alvo === 'string' && !unidade) return { ok: false, erro: 'Unidade não encontrada.' }
  const obraId = typeof alvo === 'string' ? unidade!.obraId : alvo.obraId
  const unidadeId = unidade?.id
  if (!permitido(base, autorId, obraId, 'lancar')) return { ok: false, erro: SEM_PERMISSAO_VENDAS }
  // É uma conta da obra: como as demais, só o administrador lança.
  if (!ehAdministrador(base, autorId)) return { ok: false, erro: 'Os custos da venda são lançados pelo administrador.' }
  const tipos = unidade ? categoriasDeCustoDaVenda(base) : categoriasDeVendaGerais(base)
  if (!tipos.some((item) => item.id === entrada.categoriaId)) {
    return { ok: false, erro: tipos.length === 0 ? SEM_CATEGORIAS_DE_VENDAS : 'Escolha o tipo do custo.', erros: { categoriaId: 'Escolha o tipo do custo.' } }
  }
  if (entrada.jaPago == null) return { ok: false, erro: 'Diga se já pagou ou se ainda vai pagar este custo.', erros: { situacao: 'Escolha: já paguei ou ainda vou pagar.' } }
  const guia = entrada.guia.map((arquivo) => ({ ...arquivo, tipoDoc: 'guia' }))
  const descricao = unidade ? `Apto ${unidade.numero}${entrada.detalhe.trim() ? ` · ${entrada.detalhe.trim()}` : ''}` : entrada.detalhe.trim()
  if (entrada.jaPago) {
    const pagoEm = interpretarData(entrada.dataPagamento ?? '')
    if (pagoEm === 'invalida' || pagoEm === null) return { ok: false, erro: 'Informe a data do pagamento (dia/mês/ano).', erros: { dataPagamento: 'Informe a data do pagamento.' } }
    const lancado = salvarDespesa(base, autorId, obraId, null, {
      categoriaId: entrada.categoriaId, unidadeId, descricao, aPagar: false, valor: entrada.valor, data: pagoEm, recebedor: '', etapaId: null, observacao: '',
      anexos: [...guia, ...entrada.comprovante.map((arquivo) => ({ ...arquivo, tipoDoc: 'comprovante' }))],
    }, relogio)
    if (!lancado.ok) return lancado
    const autorNome = base.usuarios.find((item) => item.id === autorId)?.nome ?? ''
    if (!unidadeId) return lancado
    return { ...lancado, base: anotarGuiaDaVistoria(lancado.base, { unidadeId, categoriaId: entrada.categoriaId }, pagoEm, autorNome, relogio) }
  }
  const vencimento = interpretarData(entrada.vencimento)
  if (vencimento === 'invalida' || vencimento === null) return { ok: false, erro: 'Informe o vencimento (dia/mês/ano).', erros: { vencimento: 'Informe o vencimento.' } }
  return salvarDespesa(base, autorId, obraId, null, {
    categoriaId: entrada.categoriaId, unidadeId, descricao,
    aPagar: true, vencimento, valor: entrada.valor, data: vencimento, recebedor: '', etapaId: null, observacao: '', anexos: guia,
  }, relogio)
}

export const GRUPOS_DE_DOCUMENTO = ['Matrícula', 'Laudo da Caixa', 'Documento da venda', 'Custo da venda', 'Comissão'] as const
export type GrupoDeDocumento = (typeof GRUPOS_DE_DOCUMENTO)[number]

export type DocumentoDeVenda = {
  /** Id do anexo. */
  id: string
  unidadeId: string
  unidade: string
  grupo: GrupoDeDocumento
  /** O que é: "Guia", "Comprovante", "Minuta"… */
  tipo: string
  /** De onde vem: "ITBI da venda · Apto 101". */
  origem: string
  nomeArquivo: string
  criadoEm: string
  /** Onde abrir: o anexo da venda ou o da despesa. */
  alvo: 'venda' | 'despesa'
}

const ROTULO_TIPO_DOC: Record<string, string> = { guia: 'Guia', comprovante: 'Comprovante de pagamento' }

/** Todos os documentos das vendas de uma obra (ou de uma só unidade): matrícula, laudo, documentos da venda, custos e comissão. */
export function documentosDeVendas(base: BaseDados, obraId: string, unidadeId?: string): DocumentoDeVenda[] {
  const lista: DocumentoDeVenda[] = []
  const unidades = base.unidades.filter((item) => item.obraId === obraId && (!unidadeId || item.id === unidadeId))
  for (const unidade of unidades) {
    const base_ = { unidadeId: unidade.id, unidade: unidade.numero }
    const matricula = base.matriculasUnidade.find((item) => item.unidadeId === unidade.id)
    for (const anexo of matricula?.anexos ?? []) lista.push({ ...base_, id: anexo.id, grupo: 'Matrícula', tipo: 'Matrícula', origem: `Matrícula nº ${matricula!.numero}`, nomeArquivo: anexo.nomeArquivo, criadoEm: anexo.criadoEm, alvo: 'venda' })
    const laudo = base.laudosUnidade.find((item) => item.unidadeId === unidade.id)
    for (const anexo of laudo?.anexos ?? []) lista.push({ ...base_, id: anexo.id, grupo: 'Laudo da Caixa', tipo: 'Laudo da Caixa', origem: 'Vistoria e laudo', nomeArquivo: anexo.nomeArquivo, criadoEm: anexo.criadoEm, alvo: 'venda' })
    for (const venda of base.vendasUnidade.filter((item) => item.unidadeId === unidade.id)) {
      for (const anexo of venda.anexos) lista.push({ ...base_, id: anexo.id, grupo: 'Documento da venda', tipo: nomeDoTipoDeDocumento(anexo.tipoDoc ?? 'Outros'), origem: venda.desistiuEm ? 'Venda desfeita' : 'Venda', nomeArquivo: anexo.nomeArquivo, criadoEm: anexo.criadoEm, alvo: 'venda' })
    }
    for (const despesa of base.despesas.filter((item) => item.unidadeId === unidade.id && item.obraId === obraId)) {
      const ehComissao = base.vendasUnidade.some((item) => item.comissaoDespesaId === despesa.id)
      const categoria = base.categoriasDespesa.find((item) => item.id === despesa.categoriaId)?.nome ?? 'Custo'
      for (const anexo of despesa.anexos) {
        lista.push({
          ...base_, id: anexo.id, grupo: ehComissao ? 'Comissão' : 'Custo da venda', tipo: ROTULO_TIPO_DOC[anexo.tipoDoc ?? ''] ?? 'Anexo',
          origem: `${ehComissao ? 'Comissão do corretor' : categoria} · ${despesa.situacao === 'a_pagar' ? 'a pagar' : 'pago'}`, nomeArquivo: anexo.nomeArquivo, criadoEm: anexo.criadoEm, alvo: 'despesa',
        })
      }
    }
  }
  return lista.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
}

export const SO_ADMIN_GERA_COMISSAO = 'Só o administrador gera a conta a pagar da comissão.'
export const AVISO_ADIANTAMENTO = 'Pagamento antes do depósito da Caixa'

/**
 * Gera a conta a pagar da comissão do corretor (percentual mais o extra). Com a venda concluída é o caminho normal.
 * Antes do depósito da Caixa só vale como adiantamento, exceção do administrador, e a venda fica marcada.
 */
export function gerarContaDaComissao(base: BaseDados, autorId: string, vendaId: string, entrada: { vencimento: string; adiantamento: boolean }, relogio: Relogio): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  if (!ehAdministrador(base, autorId)) return { ok: false, erro: SO_ADMIN_GERA_COMISSAO }
  const { venda } = achada
  if (venda.comissaoDespesaId && base.despesas.some((item) => item.id === venda.comissaoDespesaId)) return { ok: false, erro: 'A conta da comissão já foi gerada.' }
  const concluida = situacaoDaVenda(venda) === 'concluida'
  if (!concluida && !entrada.adiantamento) return { ok: false, erro: 'A comissão só é liberada depois que a Caixa deposita. Para pagar antes, use o adiantamento.' }
  if (!venda.corretorId) return { ok: false, erro: 'Informe o corretor da venda antes de gerar a conta da comissão.' }
  const comissao = comissaoDaVenda(venda)
  if (!(comissao.total > 0)) return { ok: false, erro: 'Informe o valor da Caixa e o percentual da comissão antes de gerar a conta.' }
  const categoria = categoriaDaComissao(base)
  if (!categoria) return { ok: false, erro: SEM_CATEGORIAS_DE_VENDAS }
  const unidade = base.unidades.find((item) => item.id === venda.unidadeId)
  const corretor = base.pessoas.find((item) => item.id === venda.corretorId)
  if (!corretor) return { ok: false, erro: 'Informe o corretor da venda antes de gerar a conta da comissão.' }
  const vencimento = interpretarData(entrada.vencimento)
  if (vencimento === 'invalida' || vencimento === null) return { ok: false, erro: 'Informe o vencimento (dia/mês/ano).', erros: { vencimento: 'Informe o vencimento.' } }
  const feita = salvarDespesa(base, autorId, venda.obraId, null, {
    categoriaId: categoria.id, unidadeId: venda.unidadeId, descricao: `Apto ${unidade?.numero ?? ''}${corretor ? ` · ${corretor.nome}` : ''}${concluida ? '' : ` · ${AVISO_ADIANTAMENTO}`}`,
    aPagar: true, vencimento, valor: comissao.total, data: vencimento, recebedor: corretor?.nome ?? '', etapaId: null, observacao: concluida ? '' : AVISO_ADIANTAMENTO, anexos: [],
  }, relogio)
  if (!feita.ok) return feita
  return { ok: true, id: feita.id, base: trocarVenda(feita.base, { ...venda, comissaoDespesaId: feita.id, ...(concluida ? {} : { comissaoAdiantada: true }) }) }
}

// ---------------------------------------------------------------- valor extra do cliente

const centavos = (valor: number) => Math.round(valor * 100)

/** Divide o valor em parcelas iguais, uma por mês a partir do primeiro vencimento (aaaa-mm-dd). A última absorve os centavos que sobram. */
export function dividirEmParcelas(total: number, quantidade: number, primeiroVencimento: string): { vencimento: string; valor: number }[] {
  if (!(quantidade >= 1) || !Number.isInteger(quantidade) || !(total > 0)) return []
  const todos = centavos(total)
  const cada = Math.floor(todos / quantidade)
  return Array.from({ length: quantidade }, (_, i) => ({
    vencimento: somarMeses(primeiroVencimento, i),
    valor: (i === quantidade - 1 ? todos - cada * (quantidade - 1) : cada) / 100,
  }))
}

export type EntradaExtraDoCliente = {
  valor: number
  /** Cada parcela com a data (dd/mm/aaaa) e o valor como a pessoa digitou. A soma tem de bater com o valor. */
  parcelas: { vencimento: string; valor: number }[]
  /** A empresa que recebe e a conta dela, escolhidas no cadastro de empresas. */
  credorId: string | null
  contaId: string | null
  jurosMensalPercentual: number | null
  multaPercentual: number | null
  avalista: { nome: string; cpf: string; telefone: string; endereco: string } | null
}

export const MAXIMO_DE_PARCELAS_DO_EXTRA = 60

/** Registra o valor extra do cliente e suas parcelas. As datas e os valores são livres, desde que a soma feche. */
export function salvarExtraDoCliente(base: BaseDados, autorId: string, vendaId: string, entrada: EntradaExtraDoCliente, relogio: Relogio): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  const { venda, autor } = achada
  const erros: Record<string, string> = {}
  if (!(Number.isFinite(entrada.valor) && entrada.valor > 0)) erros.valorExtra = 'Informe o valor extra.'
  if (entrada.parcelas.length === 0) erros.parcelas = 'Gere as parcelas.'
  if (entrada.parcelas.length > MAXIMO_DE_PARCELAS_DO_EXTRA) erros.parcelas = `No máximo ${MAXIMO_DE_PARCELAS_DO_EXTRA} parcelas.`
  const recebidas = new Map((venda.extraDoCliente?.parcelas ?? []).filter((item) => item.recebidaEm || item.baixa).map((item) => [item.numero, item]))
  const lista: ParcelaDoExtra[] = []
  entrada.parcelas.forEach((parcela, i) => {
    const data = interpretarData(parcela.vencimento)
    if (data === 'invalida' || data === null) erros[`parcela${i}vencimento`] = `Informe o vencimento da parcela ${i + 1}.`
    if (!(Number.isFinite(parcela.valor) && parcela.valor > 0)) erros[`parcela${i}valor`] = `Informe o valor da parcela ${i + 1}.`
    if (typeof data === 'string' && Number.isFinite(parcela.valor)) {
      const antiga = recebidas.get(i + 1)
      lista.push({ id: antiga?.id ?? relogio.novoId(), numero: i + 1, vencimento: data, valor: Math.round(parcela.valor * 100) / 100, ...(antiga?.recebidaEm ? { recebidaEm: antiga.recebidaEm } : {}), ...(antiga?.baixa ? { baixa: antiga.baixa } : {}) })
    }
  })
  if (!erros.parcelas && !erros.valorExtra && !Object.keys(erros).length) {
    const soma = lista.reduce((total, item) => total + centavos(item.valor), 0)
    if (soma !== centavos(entrada.valor)) erros.valorExtra = 'A soma das parcelas não bate com o valor extra.'
  }
  const credor = entrada.credorId ? base.empresas.find((item) => item.id === entrada.credorId) : undefined
  if (entrada.credorId && !credor) erros.credorId = 'Escolha uma empresa da lista.'
  const conta = credor && entrada.contaId ? credor.contas.find((item) => item.id === entrada.contaId) : undefined
  if (entrada.contaId && !conta) erros.contaId = 'Escolha uma conta da empresa.'
  const porcentagem = (valor: number | null, campo: string, nome: string) => {
    if (valor !== null && !(valor >= 0 && valor <= 100)) erros[campo] = `${nome}: informe de 0 a 100.`
  }
  // Juros e multa são do administrador. Quem não é usa o que já estava na venda ou o padrão das configurações de vendas.
  const padrao = configuracaoDeVendas(base)
  const admin = ehAdministrador(base, autorId)
  const juros = admin ? entrada.jurosMensalPercentual : venda.extraDoCliente ? venda.extraDoCliente.jurosMensalPercentual : padrao.jurosMensalPercentual
  const multa = admin ? entrada.multaPercentual : venda.extraDoCliente ? venda.extraDoCliente.multaPercentual : padrao.multaPercentual
  porcentagem(juros, 'juros', 'Juros')
  porcentagem(multa, 'multa', 'Multa')
  let avalista: ExtraDoCliente['avalista'] = null
  if (entrada.avalista && (entrada.avalista.nome.trim() || entrada.avalista.cpf.trim())) {
    if (!entrada.avalista.nome.trim()) erros.avalistaNome = 'Informe o nome do avalista.'
    if (!cpfValido(entrada.avalista.cpf)) erros.avalistaCpf = 'CPF do avalista inválido.'
    if (entrada.avalista.telefone.trim() && !telefoneValido(entrada.avalista.telefone)) erros.avalistaTelefone = 'Telefone do avalista inválido.'
    avalista = { nome: entrada.avalista.nome.trim(), cpf: soDigitos(entrada.avalista.cpf), telefone: entrada.avalista.telefone.trim() ? formatarTelefone(entrada.avalista.telefone) : '', endereco: entrada.avalista.endereco.trim() }
  }
  const primeiro = Object.values(erros)[0]
  if (primeiro) return { ok: false, erro: primeiro, erros }
  const extra: ExtraDoCliente = {
    valor: Math.round(entrada.valor * 100) / 100, parcelas: lista, credorId: credor?.id ?? null, contaId: conta?.id ?? null,
    credor: credor ? nomeDaEmpresa(credor) : '', contaDeDestino: conta ? rotuloDaConta(conta) : '',
    jurosMensalPercentual: juros, multaPercentual: multa, avalista,
    atualizadoEm: relogio.agora(), atualizadoPorNome: autor.usuario.nome,
  }
  return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, extraDoCliente: extra }) }
}

/** Troca só o credor e a conta do valor extra, sem mexer nas parcelas (vale também com parcelas já recebidas). */
export function definirCredorDoExtra(base: BaseDados, autorId: string, vendaId: string, entrada: { credorId: string | null; contaId: string | null }, relogio: Relogio): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  const { venda, autor } = achada
  const extra = venda.extraDoCliente
  if (!extra) return { ok: false, erro: 'Esta venda não tem valor extra.' }
  const credor = entrada.credorId ? base.empresas.find((item) => item.id === entrada.credorId) : undefined
  if (entrada.credorId && !credor) return { ok: false, erro: 'Escolha uma empresa da lista.', erros: { credorId: 'Escolha uma empresa da lista.' } }
  const conta = credor && entrada.contaId ? credor.contas.find((item) => item.id === entrada.contaId) : undefined
  if (entrada.contaId && !conta) return { ok: false, erro: 'Escolha uma conta da empresa.', erros: { contaId: 'Escolha uma conta da empresa.' } }
  const novo: ExtraDoCliente = {
    ...extra, credorId: credor?.id ?? null, contaId: conta?.id ?? null,
    credor: credor ? nomeDaEmpresa(credor) : '', contaDeDestino: conta ? rotuloDaConta(conta) : '',
    atualizadoEm: relogio.agora(), atualizadoPorNome: autor.usuario.nome,
  }
  return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, extraDoCliente: novo }) }
}

/** Alíquota do RET desta venda: 1% ou 4%, conforme a renda do comprador. Só o administrador, e só em obra RET. */
export function definirAliquotaDoRet(base: BaseDados, autorId: string, vendaId: string, aliquota: 1 | 4): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  if (!ehAdministrador(base, autorId)) return { ok: false, erro: 'Só o administrador define a alíquota do RET.' }
  const { venda } = achada
  if ((base.dadosFiscaisObra ?? []).find((item) => item.obraId === venda.obraId)?.regime !== 'ret') return { ok: false, erro: 'Esta obra não é RET: a alíquota de 1% ou 4% só vale em obra RET.' }
  if (aliquota !== 1 && aliquota !== 4) return { ok: false, erro: 'A alíquota do RET é 1% ou 4%.' }
  return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, aliquotaRet: aliquota }) }
}

/** Remove o valor extra, desde que nenhuma parcela tenha sido recebida. */
export function removerExtraDoCliente(base: BaseDados, autorId: string, vendaId: string): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  const { venda } = achada
  if (!venda.extraDoCliente) return { ok: false, erro: 'Esta venda não tem valor extra.' }
  if (venda.extraDoCliente.parcelas.some((item) => item.recebidaEm)) return { ok: false, erro: 'Já há parcela recebida: não dá para remover o valor extra.' }
  const { extraDoCliente: _tirado, ...resto } = venda
  return { ok: true, id: venda.id, base: trocarVenda(base, resto) }
}

/** Marca uma parcela como recebida (ou desfaz). Só o administrador. */
export function receberParcelaDoExtra(base: BaseDados, autorId: string, vendaId: string, parcelaId: string, data: string | null): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  if (!ehAdministrador(base, autorId)) return { ok: false, erro: 'Só o administrador registra o recebimento das parcelas.' }
  const { venda } = achada
  const extra = venda.extraDoCliente
  const parcela = extra?.parcelas.find((item) => item.id === parcelaId)
  if (!extra || !parcela) return { ok: false, erro: 'Parcela não encontrada.' }
  if (data !== null && parcela.baixa) return { ok: false, erro: 'Esta parcela teve baixa sem pagamento. Desfaça a baixa antes de registrar o recebimento.' }
  let recebidaEm: string | undefined
  if (data !== null) {
    const valor = interpretarData(data)
    if (valor === 'invalida' || valor === null) return { ok: false, erro: 'Informe a data do recebimento (dia/mês/ano).', erros: { recebidaEm: 'Informe a data.' } }
    recebidaEm = valor
  }
  const parcelas = extra.parcelas.map((item) => {
    if (item.id !== parcelaId) return item
    const { recebidaEm: _antiga, ...semData } = item
    return recebidaEm ? { ...semData, recebidaEm } : semData
  })
  return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, extraDoCliente: { ...extra, parcelas } }) }
}

/** Dá baixa na parcela inteira sem recebimento, com a data e o motivo (ou desfaz a baixa, com `null`). Só o administrador. */
export function baixarParcelaDoExtra(base: BaseDados, autorId: string, vendaId: string, parcelaId: string, entrada: { data: string; motivo: string } | null): Resultado {
  const achada = vendaEditavel(base, autorId, vendaId)
  if (typeof achada === 'string') return { ok: false, erro: achada }
  if (!ehAdministrador(base, autorId)) return { ok: false, erro: 'Só o administrador dá baixa nas parcelas.' }
  const { venda, autor } = achada
  const extra = venda.extraDoCliente
  const parcela = extra?.parcelas.find((item) => item.id === parcelaId)
  if (!extra || !parcela) return { ok: false, erro: 'Parcela não encontrada.' }
  let baixa: ParcelaDoExtra['baixa']
  if (entrada) {
    if (parcela.recebidaEm) return { ok: false, erro: 'Esta parcela já foi recebida. Desfaça o recebimento antes de dar baixa.' }
    const data = interpretarData(entrada.data)
    if (data === 'invalida' || data === null) return { ok: false, erro: 'Informe a data da baixa (dia/mês/ano).', erros: { recebidaEm: 'Informe a data.' } }
    const motivo = entrada.motivo.trim()
    if (!motivo) return { ok: false, erro: 'Escreva o motivo da baixa sem pagamento.', erros: { motivoBaixa: 'Escreva o motivo.' } }
    baixa = { em: data, motivo, porNome: autor.usuario.nome }
  }
  const parcelas = extra.parcelas.map((item) => {
    if (item.id !== parcelaId) return item
    const { baixa: _antiga, ...semBaixa } = item
    return baixa ? { ...semBaixa, baixa } : semBaixa
  })
  return { ok: true, id: venda.id, base: trocarVenda(base, { ...venda, extraDoCliente: { ...extra, parcelas } }) }
}

export const totalBaixadoDoExtra = (extra: Pick<ExtraDoCliente, 'parcelas'> | undefined): number =>
  (extra?.parcelas ?? []).filter((item) => item.baixa).reduce((total, item) => total + centavos(item.valor), 0) / 100

/** Preço do apartamento menos o que a Caixa paga. Positivo: sobra para o cliente pagar à parte (o valor extra). Zero ou negativo: a venda fecha só pelo valor da Caixa. */
export function diferencaDaVenda(precoDaUnidade: number | null | undefined, valorCaixa: number | null | undefined): number | null {
  if (!(typeof precoDaUnidade === 'number' && precoDaUnidade > 0) || !(typeof valorCaixa === 'number' && valorCaixa > 0)) return null
  return Math.round((precoDaUnidade - valorCaixa) * 100) / 100
}

export const totalRecebidoDoExtra = (extra: Pick<ExtraDoCliente, 'parcelas'> | undefined): number =>
  (extra?.parcelas ?? []).filter((item) => item.recebidaEm).reduce((total, item) => total + centavos(item.valor), 0) / 100

export const parcelasDoExtraEmAtraso = (extra: Pick<ExtraDoCliente, 'parcelas'> | undefined, hoje: string): ParcelaDoExtra[] =>
  (extra?.parcelas ?? []).filter((item) => !item.recebidaEm && !item.baixa && item.vencimento < hoje)
