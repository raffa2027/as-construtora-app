import { categoriasParaLancar, podeGerirCategorias } from '@/domain/categoriasDespesa'
import { ehCategoriaDeVenda } from '@/domain/custosDeVenda'
import { formatarMoeda } from '@/domain/datas'
import { dataValida } from '@/domain/recebimentos'
import type { Resultado } from '@/domain/operacoes'
import { podeAprovarPedido, podeEditarPedido, podeVerPedido } from '@/domain/pedidos'
import { diasParaOPrazo } from '@/domain/empreitadas'
import { estoqueDaObra } from '@/domain/estoque'
import { ID_CATEGORIA_MATERIAL_AVULSO } from '@/domain/materialAvulso'
import { anotarGuiaDaVistoria } from '@/domain/vistoriaPaga'
import type { AnexoRecebimento, ArquivoRevisao, BaseDados, Despesa, Relogio, DestinoPedido, MaterialAvulso } from '@/domain/tipos'

/**
 * Despesas da obra, lançadas à mão e sempre com categoria. O engenheiro lança só o que pagou do próprio bolso, até o limite do mês, e acrescenta anexos; só o administrador lança contas a pagar, corrige, exclui,
 * remove anexo e dispensa o comprovante. É registro do que foi gasto fora do aplicativo.
 */

export const SEM_PERMISSAO_DESPESA = 'Você não tem permissão para lançar despesas nesta obra.'
export const SO_ADMIN_DESPESA_EMPRESA = 'As despesas da empresa são só do administrador.'
export const SO_ADMIN_CORRIGE_DESPESA = 'Só o administrador corrige ou exclui uma despesa lançada.'

export const podeVerDespesas = podeVerPedido
export const podeLancarDespesa = podeEditarPedido
export const podeCorrigirDespesa = podeAprovarPedido

/** As mesmas três perguntas para uma obra ou, com `obraId` nulo, para a empresa (só o administrador). */
export const podeVerDespesasEm = (base: BaseDados, usuarioId: string, obraId: string | null) => (obraId ? podeVerDespesas(base, usuarioId, obraId) : podeGerirCategorias(base, usuarioId))
export const podeLancarDespesaEm = (base: BaseDados, usuarioId: string, obraId: string | null) => (obraId ? podeLancarDespesa(base, usuarioId, obraId) : podeGerirCategorias(base, usuarioId))
export const podeCorrigirDespesaEm = (base: BaseDados, usuarioId: string, obraId: string | null) => (obraId ? podeCorrigirDespesa(base, usuarioId, obraId) : podeGerirCategorias(base, usuarioId))

const arredondar = (valor: number) => Math.round((valor + Number.EPSILON) * 100) / 100
const ator = (base: BaseDados, usuarioId: string) => base.usuarios.find((item) => item.id === usuarioId) ?? null

/** Quem corrige, exclui, remove anexo e dispensa o comprovante desta despesa: na obra, quem aprova; na empresa, o administrador. */
const podeAdministrarDespesa = (base: BaseDados, usuarioId: string, despesa: Despesa) =>
  despesa.obraId ? podeCorrigirDespesa(base, usuarioId, despesa.obraId) : podeGerirCategorias(base, usuarioId)

export type EntradaDespesa = {
  categoriaId: string
  /** Custo de venda: o apartamento a que a conta pertence (da mesma obra). */
  unidadeId?: string
  /** Só na despesa administrativa: a empresa dona dela. */
  empresaId?: string
  /** Detalhe opcional. Em branco, a descrição fica só "Categoria · mês de ano". */
  descricao: string
  /** aaaa-mm. Sem ele, vale o mês da data. */
  mesReferencia?: string
  /** Conta a pagar (só o administrador): pede `vencimento` no lugar da data do pagamento. */
  aPagar?: boolean
  vencimento?: string
  /** O engenheiro pagou do bolso: a despesa entra como paga e fica "a reembolsar". O engenheiro lança sempre em nome dele; o administrador diz qual engenheiro pagou em `pagadorId`. */
  pagoPorEngenheiro?: boolean
  pagadorId?: string
  /** Só ao lançar uma conta a pagar em várias parcelas: o vencimento e o valor de cada uma, como a pessoa digitou. A soma tem de bater com `valor`, que é o total. Uma só é um pagamento só. */
  parcelasLista?: { vencimento: string; valor: number }[]
  valor: number
  data: string
  recebedor: string
  etapaId: string | null
  /** Atendimento de pós-obra a que o gasto pertence (opcional). */
  atendimentoId?: string | null
  observacao: string
  /** Só ao lançar: os arquivos já guardados no aparelho. */
  anexos?: ArquivoRevisao[]
  /** Obrigatório na categoria Material avulso da obra. */
  materiais?: { materialId: string; quantidade: number; valor: number; destino: DestinoPedido | null }[]
}

function novoAnexo(arquivo: ArquivoRevisao, autor: { id: string; nome: string }, relogio: Relogio): AnexoRecebimento {
  return { ...arquivo, id: relogio.novoId(), criadoEm: relogio.agora(), criadoPorId: autor.id, criadoPorNome: autor.nome }
}

export const MAXIMO_DE_PARCELAS = 60
export const DIAS_DE_AVISO_DA_CONTA = 5
export const SO_ADMIN_CONTA_A_PAGAR = 'Contas a pagar são só do administrador.'
export const MATERIAL_A_PRAZO = 'Material comprado a prazo entra por pedido de compra. Aqui só o que já foi pago.'
export const SEM_ANEXO_NA_CONTA = 'Anexe a foto ou o PDF da conta.'

export const SEM_TIPO_NA_DESPESA = 'Aqui você lança só o que pagou do próprio bolso.'

/** Limite mensal que o engenheiro pode pagar por conta própria nesta obra. Sem valor definido, zero. */
export const limiteMensalDoEngenheiro = (base: Pick<BaseDados, 'obras'>, obraId: string): number => base.obras.find((item) => item.id === obraId)?.limiteMensalEngenheiro ?? 0

/** Quanto o engenheiro já pagou por conta própria, lançando ele mesmo, na obra e no mês (aaaa-mm) da data do pagamento. O que o administrador lança em nome dele não conta. */
export function usadoNoMes(base: Pick<BaseDados, 'despesas'>, obraId: string, engenheiroId: string, mes: string, ignorarId?: string): number {
  return arredondar(base.despesas
    .filter((item) => item.id !== ignorarId && item.obraId === obraId && item.pagoPorEngenheiro?.id === engenheiroId && item.criadoPorId === engenheiroId && item.data.slice(0, 7) === mes)
    .reduce((soma, item) => soma + item.valor, 0))
}

export function definirLimiteMensal(base: BaseDados, autorId: string, obraId: string, valor: number): Resultado {
  if (!ator(base, autorId) || !podeGerirCategorias(base, autorId)) return { ok: false, erro: 'Só o administrador define o limite do engenheiro.' }
  if (!base.obras.some((item) => item.id === obraId)) return { ok: false, erro: 'Obra não encontrada.' }
  if (!Number.isFinite(valor) || valor < 0) return { ok: false, erro: 'Informe um valor de zero para cima.' }
  return { ok: true, id: obraId, base: { ...base, obras: base.obras.map((item) => (item.id === obraId ? { ...item, limiteMensalEngenheiro: arredondar(valor) } : item)) } }
}

export type VisaoDasContas = 'todas' | 'lancadas'

/** O que o engenheiro vê das contas a pagar da obra: todas (padrão) ou só as que ele lançou. O administrador escolhe, obra a obra. */
export const visaoDasContas = (base: Pick<BaseDados, 'obras'>, obraId: string): VisaoDasContas =>
  base.obras.find((item) => item.id === obraId)?.contasAPagarDoEngenheiro ?? 'todas'

/** Quem enxerga esta conta a pagar. O administrador vê todas; o engenheiro, as da obra em que atua, conforme a opção da obra. A da empresa é só do administrador. */
export function podeVerContaAPagar(base: BaseDados, usuarioId: string, despesa: Despesa): boolean {
  if (podeAdministrarDespesa(base, usuarioId, despesa)) return true
  if (!despesa.obraId || !podeVerDespesas(base, usuarioId, despesa.obraId)) return false
  return visaoDasContas(base, despesa.obraId) === 'todas' || despesa.criadoPorId === usuarioId
}

export function definirVisaoDasContas(base: BaseDados, autorId: string, obraId: string, visao: VisaoDasContas): Resultado {
  if (!ator(base, autorId) || !podeGerirCategorias(base, autorId)) return { ok: false, erro: 'Só o administrador escolhe quem vê as contas a pagar.' }
  if (!['todas', 'lancadas'].includes(visao)) return { ok: false, erro: 'Escolha uma opção.' }
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return { ok: false, erro: 'Obra não encontrada.' }
  return { ok: true, id: obraId, base: { ...base, obras: base.obras.map((item) => (item.id === obraId ? { ...item, contasAPagarDoEngenheiro: visao } : item)) } }
}

/** Categoria do cadastro cujo pagamento conta como diária: pede quem recebeu e, com a obra em execução, a etapa. */
export const ID_CATEGORIA_DIARIAS = 'cat-diaristas-e-servicos-avulsos'

export function ehDiaria(despesa: Pick<Despesa, 'diaria' | 'categoriaId'>): boolean {
  return Boolean(despesa.diaria) || despesa.categoriaId === ID_CATEGORIA_DIARIAS
}

/** Nomes que já receberam diária nesta obra, do mais recente para o mais antigo, para preencher com um toque. */
export function nomesDeDiaria(base: Pick<BaseDados, 'despesas'>, obraId: string, limite = 6): string[] {
  const nomes: string[] = []
  for (const despesa of [...base.despesas].reverse()) {
    if (despesa.obraId !== obraId || !ehDiaria(despesa) || !despesa.recebedor) continue
    if (!nomes.some((nome) => nome.toLocaleLowerCase('pt-BR') === despesa.recebedor.toLocaleLowerCase('pt-BR'))) nomes.push(despesa.recebedor)
  }
  return nomes.slice(0, limite)
}

/** A diária é de pós-obra quando a obra já foi concluída, quando pertence a um atendimento ou quando a despesa já nasceu pós-obra. */
export function diariaDePosObra(base: Pick<BaseDados, 'obras'>, obraId: string, atendimentoId: string | null | undefined, despesa?: Pick<Despesa, 'posObra'> | null): boolean {
  if (atendimentoId) return true
  if (despesa) return Boolean(despesa.posObra)
  const obra = base.obras.find((item) => item.id === obraId)
  return obra?.status === 'OBRA CONCLUÍDA' || obra?.status === 'EMPREENDIMENTO FINALIZADO'
}

export const contaAPagar = (despesa: Pick<Despesa, 'situacao'>) => despesa.situacao === 'a_pagar'

export function salvarDespesa(base: BaseDados, autorId: string, obraId: string | null, despesaId: string | null, entrada: EntradaDespesa, relogio: Relogio): Resultado {
  const autor = ator(base, autorId)
  const empresa = obraId === null
  const corrige = empresa ? podeGerirCategorias(base, autorId) : podeCorrigirDespesa(base, autorId, obraId)
  if (!autor || !(corrige || (!empresa && podeLancarDespesa(base, autorId, obraId)))) return { ok: false, erro: empresa ? SO_ADMIN_DESPESA_EMPRESA : SEM_PERMISSAO_DESPESA }
  const atual = despesaId ? base.despesas.find((item) => item.id === despesaId && item.obraId === obraId) : null
  if (despesaId && !atual) return { ok: false, erro: 'Despesa não encontrada.' }
  if (atual && !corrige) return { ok: false, erro: SO_ADMIN_CORRIGE_DESPESA }
  // Uma conta a pagar fica a pagar até a baixa; a situação não muda na correção.
  const aPagar = atual ? contaAPagar(atual) : Boolean(entrada.aPagar)
  // Conta a pagar é só de quem corrige (o administrador).
  if (aPagar && !corrige) return { ok: false, erro: SO_ADMIN_CONTA_A_PAGAR }
  const erros: Record<string, string> = {}
  let pagador: { id: string; nome: string } | null = null
  if (!atual) {
    if (entrada.pagoPorEngenheiro) {
      if (empresa || aPagar) erros.tipo = 'Despesa paga pelo engenheiro é da obra e já foi paga.'
      else if (corrige) {
        const escolhido = base.usuarios.find((item) => item.id === entrada.pagadorId && !item.administradorGeral)
        if (!escolhido) erros.pagadorId = 'Escolha o engenheiro que pagou.'
        else pagador = { id: escolhido.id, nome: escolhido.nome }
      } else pagador = { id: autor.id, nome: autor.nome }
    } else if (!corrige && !aPagar) erros.tipo = SEM_TIPO_NA_DESPESA
  }
  if (entrada.unidadeId && !atual && !base.unidades.some((item) => item.id === entrada.unidadeId && item.obraId === obraId)) erros.unidadeId = 'Esta unidade não é desta obra.'
  const permitidas = categoriasParaLancar(base, empresa ? 'empresa' : 'obra').some((item) => item.categoria.id === entrada.categoriaId)
  if (!entrada.categoriaId) erros.categoriaId = 'Escolha a categoria da despesa.'
  else if (!permitidas && entrada.categoriaId !== atual?.categoriaId) erros.categoriaId = 'Escolha uma categoria da lista.'
  const dataBase = aPagar ? entrada.vencimento ?? '' : entrada.data
  const mes = entrada.mesReferencia || dataBase.slice(0, 7)
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) erros.mesReferencia = 'Escolha o mês de referência.'
  if (!Number.isFinite(entrada.valor) || !(entrada.valor > 0)) erros.valor = 'Informe o valor.'
  // Despesa paga pelo engenheiro (diarista, frete) pode não ter nota: o arquivo é opcional, mas é preciso dizer quem recebeu.
  const diaria = !empresa && entrada.categoriaId === ID_CATEGORIA_DIARIAS
  const recebedor = entrada.recebedor.trim().replace(/\s+/g, ' ')
  if (diaria && !recebedor) erros.recebedor = 'Diga quem recebeu a diária.'
  // Diária de pós-obra não tem etapa: não se compara com o orçamento da obra.
  const semEtapa = diaria && diariaDePosObra(base, obraId!, entrada.atendimentoId, atual)
  if (diaria && !semEtapa && !entrada.etapaId) erros.etapaId = 'Escolha a etapa da diária.'
  if (!atual && pagador && !diaria && !recebedor) erros.recebedor = 'Diga quem recebeu o pagamento.'
  if (pagador && !corrige && obraId && dataValida(dataBase) && Number.isFinite(entrada.valor) && entrada.valor > 0 && !erros.tipo) {
    const limite = limiteMensalDoEngenheiro(base, obraId)
    const usado = usadoNoMes(base, obraId, pagador.id, dataBase.slice(0, 7))
    if (usado + entrada.valor > limite + 0.004) erros.valor = `Passa do limite do mês: já foram ${formatarMoeda(usado)} de ${formatarMoeda(limite)}. Fale com o administrador.`
  }
  if (!dataValida(dataBase)) erros[aPagar ? 'vencimento' : 'data'] = aPagar ? 'Informe o vencimento.' : 'Informe a data da despesa.'
  if (!empresa && entrada.etapaId && !base.etapas.some((item) => item.id === entrada.etapaId && item.obraId === obraId)) erros.etapaId = 'Esta etapa não é desta obra.'
  if (!empresa && entrada.atendimentoId && !base.atendimentosPosObra.some((item) => item.id === entrada.atendimentoId && item.obraId === obraId)) erros.atendimentoId = 'Este atendimento não é desta obra.'
  const lista = !atual && aPagar && (entrada.parcelasLista?.length ?? 0) > 1 ? entrada.parcelasLista! : null
  const quantidade = lista ? lista.length : 1
  if (quantidade > MAXIMO_DE_PARCELAS) erros.parcelas = `No máximo ${MAXIMO_DE_PARCELAS} parcelas.`
  if (lista) {
    // Cada parcela tem a sua data e o seu valor; o mês de referência de cada uma é o do seu vencimento. A soma tem de bater com o valor total.
    delete erros.vencimento
    delete erros.mesReferencia
    lista.forEach((parcela, i) => {
      if (!dataValida(parcela.vencimento)) erros[`parcela${i}vencimento`] = `Informe o vencimento da parcela ${i + 1}.`
      if (!Number.isFinite(parcela.valor) || !(parcela.valor > 0)) erros[`parcela${i}valor`] = `Informe o valor da parcela ${i + 1}.`
    })
    const soma = arredondar(lista.reduce((total, parcela) => total + (Number.isFinite(parcela.valor) ? parcela.valor : 0), 0))
    if (!erros.valor && Math.abs(soma - arredondar(entrada.valor)) > 0.004) erros.valor = `A soma das parcelas (${formatarMoeda(soma)}) não bate com o valor total (${formatarMoeda(arredondar(entrada.valor))}).`
  }
  const obraDaDespesa = obraId ? base.obras.find((item) => item.id === obraId) : null
  // Despesa nova de uma obra já concluída é pós-obra (retrabalho, garantia). Os custos de venda de uma unidade não entram.
  const posObra = Boolean(obraDaDespesa && !entrada.unidadeId && !ehCategoriaDeVenda(base, entrada.categoriaId) && (obraDaDespesa.status === 'OBRA CONCLUÍDA' || obraDaDespesa.status === 'EMPREENDIMENTO FINALIZADO'))
  // Material avulso: cada material com quantidade, valor e destino. Despesas antigas, lançadas sem isso, continuam podendo ser corrigidas.
  const pedeMateriais = !empresa && !(atual?.unidadeId ?? entrada.unidadeId) && entrada.categoriaId === ID_CATEGORIA_MATERIAL_AVULSO && (!atual || Boolean(atual.materiais) || (entrada.materiais?.length ?? 0) > 0)
  const materiais: MaterialAvulso[] = []
  if (pedeMateriais) {
    if (aPagar) erros.tipo = MATERIAL_A_PRAZO
    const doPosObra = atual ? Boolean(atual.posObra) : posObra
    const linhas = entrada.materiais ?? []
    if (linhas.length === 0) erros.materiais = 'Informe o material comprado.'
    linhas.forEach((linha, i) => {
      const material = base.materiais.find((item) => item.id === linha.materialId)
      const destino = linha.destino
      const destinoCerto = doPosObra ? destino?.tipo === 'pos_obra' : destino?.tipo === 'estoque' || (destino?.tipo === 'etapa' && base.etapas.some((item) => item.id === destino.etapaId && item.obraId === obraId))
      if (!material) erros[`material${i}`] = 'Escolha o material.'
      if (!(linha.quantidade > 0)) erros[`material${i}quantidade`] = 'Informe a quantidade.'
      if (!(linha.valor > 0)) erros[`material${i}valor`] = 'Informe o valor.'
      if (!destinoCerto) erros[`material${i}destino`] = 'Escolha o destino.'
      if (material && destino) materiais.push({ id: atual?.materiais?.[i]?.id ?? relogio.novoId(), materialId: material.id, nome: material.nome, unidade: material.unidade, quantidade: linha.quantidade, valor: arredondar(linha.valor), destino })
    })
    const soma = arredondar(materiais.reduce((total, item) => total + item.valor, 0))
    if (!erros.valor && Math.abs(soma - arredondar(entrada.valor)) > 0.004) erros.valor = 'O valor tem de ser a soma dos materiais.'
  }
  const primeiro = Object.values(erros)[0]
  if (primeiro) return { ok: false, erro: primeiro, erros }
  const agora = relogio.agora()
  const detalhe = entrada.descricao.trim().replace(/\s+/g, ' ')
  const categoria = base.categoriasDespesa.find((item) => item.id === entrada.categoriaId)
  const comum = {
    categoriaId: entrada.categoriaId, recebedor,
    ...(empresa && entrada.empresaId ? { empresaId: entrada.empresaId } : {}),
    ...(diaria ? { diaria: true as const } : {}),
    // Com material, quem diz a etapa é o destino de cada um.
    etapaId: empresa || semEtapa || pedeMateriais ? null : entrada.etapaId || null, observacao: entrada.observacao.trim(), detalhe,
    ...(entrada.unidadeId && !atual ? { unidadeId: entrada.unidadeId } : {}),
    ...(!empresa && entrada.atendimentoId ? { atendimentoId: entrada.atendimentoId } : {}),
    ...(pedeMateriais ? { materiais } : {}),
  }
  if (!atual) {
    const novas: Despesa[] = []
    for (let i = 0; i < quantidade; i++) {
      const vencimento = aPagar ? (lista ? lista[i].vencimento : dataBase) : undefined
      const mesDaParcela = lista ? lista[i].vencimento.slice(0, 7) : mes
      const sufixo = quantidade > 1 ? ` (${i + 1}/${quantidade})` : ''
      novas.push({
        id: relogio.novoId(), obraId, ...comum, ...(posObra ? { posObra: true } : {}), ...(posObra && obraDaDespesa?.speBaixadaEm ? { daMatriz: true } : {}), valor: arredondar(lista ? lista[i].valor : entrada.valor), descricao: tituloDaDespesa(categoria?.nome ?? '', mesDaParcela, detalhe) + sufixo,
        data: vencimento ?? entrada.data, mesReferencia: mesDaParcela,
        ...(aPagar ? { situacao: 'a_pagar' as const, vencimento, ...(quantidade > 1 ? { parcelaNumero: i + 1, parcelaTotal: quantidade } : {}) } : {}),
        ...(pagador ? { pagoPorEngenheiro: pagador, reembolso: { situacao: 'a_reembolsar' as const } } : {}),
        anexos: i === 0 ? (entrada.anexos ?? []).map((arquivo) => novoAnexo(arquivo, autor, relogio)) : [],
        criadoEm: agora, criadoPorId: autor.id, criadoPorNome: autor.nome,
      })
    }
    return { ok: true, id: novas[0].id, base: { ...base, despesas: [...base.despesas, ...novas] } }
  }
  const sufixo = atual.parcelaTotal && atual.parcelaTotal > 1 ? ` (${atual.parcelaNumero}/${atual.parcelaTotal})` : ''
  const { atendimentoId: _anterior, diaria: _diaria, materiais: _materiais, ...semAtendimento } = atual
  const novo: Despesa = {
    ...semAtendimento, ...comum, valor: arredondar(entrada.valor), descricao: tituloDaDespesa(categoria?.nome ?? '', mes, detalhe) + sufixo, mesReferencia: mes,
    data: aPagar ? dataBase : entrada.data, ...(aPagar ? { vencimento: dataBase } : {}), corrigidoEm: agora, corrigidoPorNome: autor.nome,
  }
  const corrigida = { ...base, despesas: base.despesas.map((item) => (item.id === novo.id ? novo : item)) }
  const falta = faltaNoEstoque(base, corrigida, obraId)
  if (falta) return { ok: false, erro: falta }
  return { ok: true, id: novo.id, base: corrigida }
}

/** Mensagem quando mexer numa despesa de material deixaria o estoque negativo (o material já saiu para uma etapa). */
function faltaNoEstoque(antes: BaseDados, depois: BaseDados, obraId: string | null): string | null {
  if (!obraId) return null
  const negativo = estoqueDaObra(depois, obraId).negativo
  return negativo && !estoqueDaObra(antes, obraId).negativo ? `Não dá: ${negativo} já saiu do estoque. Desfaça a saída antes.` : null
}

/** A baixa de uma conta a pagar: data e valor do pagamento, e o comprovante. Só o administrador. */
export function darBaixa(base: BaseDados, autorId: string, despesaId: string, entrada: { data: string; valor: number; anexos?: ArquivoRevisao[] }, relogio: Relogio): Resultado {
  const despesa = base.despesas.find((item) => item.id === despesaId)
  if (!despesa) return { ok: false, erro: 'Conta não encontrada.' }
  const autor = ator(base, autorId)
  if (!autor || !podeAdministrarDespesa(base, autorId, despesa)) return { ok: false, erro: SO_ADMIN_CONTA_A_PAGAR }
  if (!contaAPagar(despesa)) return { ok: false, erro: 'Esta conta já foi paga.' }
  const erros: Record<string, string> = {}
  if (!dataValida(entrada.data)) erros.data = 'Informe a data do pagamento.'
  if (!Number.isFinite(entrada.valor) || !(entrada.valor > 0)) erros.valor = 'Informe o valor pago.'
  const primeiro = Object.values(erros)[0]
  if (primeiro) return { ok: false, erro: primeiro, erros }
  const valor = arredondar(entrada.valor)
  const { situacao: _situacao, ...resto } = despesa
  const paga: Despesa = {
    ...resto, situacao: 'paga', data: entrada.data, valor, ...(valor !== despesa.valor ? { valorOriginal: despesa.valor } : {}),
    anexos: [...despesa.anexos, ...(entrada.anexos ?? []).map((arquivo) => novoAnexo({ ...arquivo, tipoDoc: arquivo.tipoDoc ?? 'comprovante' }, autor, relogio))], baixaEm: relogio.agora(), baixaPorNome: autor.nome,
  }
  const comBaixa = { ...base, despesas: base.despesas.map((item) => (item.id === despesa.id ? paga : item)) }
  return { ok: true, id: despesa.id, base: anotarGuiaDaVistoria(comBaixa, paga, entrada.data, autor.nome, relogio) }
}

/** O administrador devolveu ao engenheiro o que ele pagou do bolso. A despesa continua registrada como paga. */
export function reembolsar(base: BaseDados, autorId: string, despesaId: string, entrada: { data: string; anexos?: ArquivoRevisao[] }, relogio: Relogio): Resultado {
  const despesa = base.despesas.find((item) => item.id === despesaId)
  if (!despesa) return { ok: false, erro: 'Despesa não encontrada.' }
  const autor = ator(base, autorId)
  if (!autor || !podeAdministrarDespesa(base, autorId, despesa)) return { ok: false, erro: 'Só o administrador dá a baixa do reembolso.' }
  if (despesa.reembolso?.situacao !== 'a_reembolsar') return { ok: false, erro: 'Esta despesa não tem reembolso pendente.' }
  if (!dataValida(entrada.data)) return { ok: false, erro: 'Informe a data do reembolso.', erros: { data: 'Informe a data.' } }
  const reembolso = { situacao: 'reembolsada' as const, data: entrada.data, porNome: autor.nome, anexos: (entrada.anexos ?? []).map((arquivo) => novoAnexo(arquivo, autor, relogio)) }
  return { ok: true, id: despesa.id, base: { ...base, despesas: base.despesas.map((item) => (item.id === despesa.id ? { ...item, reembolso } : item)) } }
}

/** Desfaz a baixa de uma conta: ela volta a ficar a pagar, com o valor e o vencimento combinados. Os arquivos anexados ficam. Só o administrador. */
export function desfazerBaixa(base: BaseDados, autorId: string, despesaId: string): Resultado {
  const despesa = base.despesas.find((item) => item.id === despesaId)
  if (!despesa) return { ok: false, erro: 'Conta não encontrada.' }
  if (!ator(base, autorId) || !podeAdministrarDespesa(base, autorId, despesa)) return { ok: false, erro: SO_ADMIN_CONTA_A_PAGAR }
  if (contaAPagar(despesa) || !despesa.vencimento) return { ok: false, erro: 'Só uma conta que estava a pagar volta a ficar em aberto.' }
  const { valorOriginal, baixaEm: _baixaEm, baixaPorNome: _baixaPorNome, contaPagaId: _contaId, contaPaga: _conta, ...resto } = despesa
  const aberta: Despesa = { ...resto, situacao: 'a_pagar', data: despesa.vencimento, valor: valorOriginal ?? despesa.valor }
  return { ok: true, id: despesa.id, base: { ...base, despesas: base.despesas.map((item) => (item.id === despesa.id ? aberta : item)) } }
}

/** Desfaz a baixa do reembolso: a empresa volta a dever ao engenheiro. O comprovante do reembolso fica guardado. Só o administrador. */
export function desfazerReembolso(base: BaseDados, autorId: string, despesaId: string): Resultado {
  const despesa = base.despesas.find((item) => item.id === despesaId)
  if (!despesa) return { ok: false, erro: 'Despesa não encontrada.' }
  if (!ator(base, autorId) || !podeAdministrarDespesa(base, autorId, despesa)) return { ok: false, erro: 'Só o administrador desfaz a baixa do reembolso.' }
  if (despesa.reembolso?.situacao !== 'reembolsada') return { ok: false, erro: 'Esta despesa não foi reembolsada.' }
  const reembolso = { situacao: 'a_reembolsar' as const, ...(despesa.reembolso.anexos?.length ? { anexos: despesa.reembolso.anexos } : {}) }
  return { ok: true, id: despesa.id, base: { ...base, despesas: base.despesas.map((item) => (item.id === despesa.id ? { ...item, reembolso } : item)) } }
}

export const reembolsoPendente = (despesa: Pick<Despesa, 'reembolso'>) => despesa.reembolso?.situacao === 'a_reembolsar'

/** O que a empresa deve a engenheiros por contas que eles pagaram. Só o administrador. Das mais antigas às mais novas. */
export function reembolsosPendentes(base: BaseDados, usuarioId: string): Despesa[] {
  return base.despesas.filter((item) => reembolsoPendente(item) && podeAdministrarDespesa(base, usuarioId, item)).sort((a, b) => a.data.localeCompare(b.data) || a.criadoEm.localeCompare(b.criadoEm))
}

export function excluirDespesa(base: BaseDados, autorId: string, despesaId: string): Resultado {
  const despesa = base.despesas.find((item) => item.id === despesaId)
  if (!despesa) return { ok: false, erro: 'Despesa não encontrada.' }
  if (!ator(base, autorId) || !podeAdministrarDespesa(base, autorId, despesa)) return { ok: false, erro: SO_ADMIN_CORRIGE_DESPESA }
  const sem = { ...base, despesas: base.despesas.filter((item) => item.id !== despesaId) }
  const falta = faltaNoEstoque(base, sem, despesa.obraId)
  if (falta) return { ok: false, erro: falta }
  return { ok: true, base: sem }
}

export function anexarADespesa(base: BaseDados, autorId: string, despesaId: string, arquivos: ArquivoRevisao[], relogio: Relogio): Resultado {
  const despesa = base.despesas.find((item) => item.id === despesaId)
  if (!despesa) return { ok: false, erro: 'Despesa não encontrada.' }
  const autor = ator(base, autorId)
  if (!autor || !(podeAdministrarDespesa(base, autorId, despesa) || (despesa.obraId && podeLancarDespesa(base, autorId, despesa.obraId)))) return { ok: false, erro: SEM_PERMISSAO_DESPESA }
  if (arquivos.length === 0) return { ok: false, erro: 'Escolha a foto ou o PDF.' }
  const novos = arquivos.map((arquivo) => novoAnexo(arquivo, autor, relogio))
  return { ok: true, id: despesa.id, base: { ...base, despesas: base.despesas.map((item) => (item.id === despesa.id ? { ...item, anexos: [...item.anexos, ...novos] } : item)) } }
}

export function removerAnexoDaDespesa(base: BaseDados, autorId: string, despesaId: string, anexoId: string): Resultado {
  const despesa = base.despesas.find((item) => item.id === despesaId)
  if (!despesa) return { ok: false, erro: 'Despesa não encontrada.' }
  if (!ator(base, autorId) || !podeAdministrarDespesa(base, autorId, despesa)) return { ok: false, erro: 'Só o administrador remove um anexo da despesa.' }
  if (!despesa.anexos.some((item) => item.id === anexoId)) return { ok: false, erro: 'Anexo não encontrado.' }
  return { ok: true, base: { ...base, despesas: base.despesas.map((item) => (item.id === despesa.id ? { ...item, anexos: item.anexos.filter((anexo) => anexo.id !== anexoId) } : item)) } }
}

/** O administrador diz que esta despesa não tem comprovante e está tudo certo: o alerta some. Ele pode desfazer. */
export function dispensarComprovante(base: BaseDados, autorId: string, despesaId: string, dispensar: boolean, relogio: Relogio): Resultado {
  const despesa = base.despesas.find((item) => item.id === despesaId)
  if (!despesa) return { ok: false, erro: 'Despesa não encontrada.' }
  const autor = ator(base, autorId)
  if (!autor || !podeAdministrarDespesa(base, autorId, despesa)) return { ok: false, erro: 'Só o administrador dispensa o comprovante.' }
  const { dispensaComprovanteEm: _a, dispensaComprovantePorNome: _b, ...resto } = despesa
  const novo: Despesa = dispensar ? { ...resto, dispensaComprovanteEm: relogio.agora(), dispensaComprovantePorNome: autor.nome } : resto
  return { ok: true, id: despesa.id, base: { ...base, despesas: base.despesas.map((item) => (item.id === despesa.id ? novo : item)) } }
}

/** Despesas sem nenhum arquivo e sem dispensa, nas obras em que a pessoa corrige e na empresa (o administrador). É o que gera o alerta. */
export function despesasSemComprovante(base: BaseDados, usuarioId: string): Despesa[] {
  return base.despesas
    .filter((item) => !contaAPagar(item) && item.anexos.length === 0 && !item.dispensaComprovanteEm && podeAdministrarDespesa(base, usuarioId, item))
    .sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))
}

// ---------------------------------------------------------------- referência e repetição

const NOMES_DOS_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "2026-12" vira "dezembro de 2026". */
export function nomeDoMes(mes: string): string {
  const [ano, numero] = mes.split('-')
  return `${NOMES_DOS_MESES[Number(numero) - 1] ?? ''} de ${ano}`
}

/** O mês a que a despesa se refere. As antigas, sem mês de referência, valem pelo mês da data. */
export const mesDaDespesa = (despesa: Pick<Despesa, 'mesReferencia' | 'data'>): string => despesa.mesReferencia || despesa.data.slice(0, 7)

/** O texto padrão da despesa, igual todo mês: "Aluguel da sede · ref. novembro de 2026", e o detalhe depois, se houver. */
export const tituloDaDespesa = (categoria: string, mes: string, detalhe: string): string => [categoria, `ref. ${nomeDoMes(mes)}`, detalhe].filter(Boolean).join(' · ')

/** "2026-12" → "2027-01"; com `passo` -1, o mês anterior. */
export function somarMeses(mes: string, passo: number): string {
  const [ano, numero] = mes.split('-').map(Number)
  const total = ano * 12 + (numero - 1) + passo
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

/** A despesa mais recente desta categoria nesta obra (ou na empresa), para repetir. */
export function ultimaDaCategoria(base: BaseDados, obraId: string | null, categoriaId: string): Despesa | null {
  return base.despesas
    .filter((item) => item.obraId === obraId && item.categoriaId === categoriaId)
    .sort((a, b) => mesDaDespesa(b).localeCompare(mesDaDespesa(a)) || b.criadoEm.localeCompare(a.criadoEm))[0] ?? null
}

/** Já existe despesa desta categoria neste mês de referência? Serve para avisar antes de lançar em dobro. */
export function despesaDoMesNaCategoria(base: BaseDados, obraId: string | null, categoriaId: string, mes: string, ignorarId?: string): Despesa | null {
  return base.despesas.find((item) => item.obraId === obraId && item.categoriaId === categoriaId && mesDaDespesa(item) === mes && item.id !== ignorarId) ?? null
}

// ---------------------------------------------------------------- consulta

export type LinhaDeDespesa = { despesa: Despesa; grupoId: string; grupo: string; categoria: string; etapa: string }

/** Da obra, ou da empresa quando `obraId` é nulo. */
export function despesasDaObra(base: BaseDados, obraId: string | null, comContasAPagar = true): LinhaDeDespesa[] {
  return base.despesas.filter((item) => item.obraId === obraId && (comContasAPagar || !contaAPagar(item))).map((despesa) => {
    const categoria = base.categoriasDespesa.find((item) => item.id === despesa.categoriaId)
    const grupo = base.gruposDespesa.find((item) => item.id === categoria?.grupoId)
    return { despesa, grupoId: grupo?.id ?? '', grupo: grupo?.nome ?? '', categoria: categoria?.nome ?? '', etapa: base.etapas.find((item) => item.id === despesa.etapaId)?.nome ?? '' }
  }).sort((a, b) => {
    // Primeiro as contas a pagar, da que vence antes (as vencidas no alto) até a que vence mais longe; depois as já pagas, da mais recente para a mais antiga.
    const abertaA = contaAPagar(a.despesa)
    const abertaB = contaAPagar(b.despesa)
    if (abertaA !== abertaB) return abertaA ? -1 : 1
    if (abertaA) return (a.despesa.vencimento ?? a.despesa.data).localeCompare(b.despesa.vencimento ?? b.despesa.data) || a.despesa.criadoEm.localeCompare(b.despesa.criadoEm)
    return b.despesa.data.localeCompare(a.despesa.data) || b.despesa.criadoEm.localeCompare(a.despesa.criadoEm)
  })
}

export type FiltroDeDespesas = {
  comprovante: 'todos' | 'com' | 'sem' | 'a_pagar'; busca: string; grupoId: string; categoriaId: string; etapaId: string; de: string; ate: string
  /** aaaa-mm, o mês de referência. Quando preenchido, vale no lugar de De e Até. */
  mes?: string
}

/** Os meses (aaaa-mm) que têm despesa, do mais antigo ao mais recente. */
export function mesesComDespesa(linhas: LinhaDeDespesa[]): string[] {
  return [...new Set(linhas.map((linha) => mesDaDespesa(linha.despesa)))].sort()
}

const semAcento = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')

export function filtrarDespesas(linhas: LinhaDeDespesa[], filtro: FiltroDeDespesas): LinhaDeDespesa[] {
  const palavras = semAcento(filtro.busca).split(/\s+/).filter(Boolean)
  return linhas.filter((linha) => {
    const tem = linha.despesa.anexos.length > 0
    const aberta = contaAPagar(linha.despesa)
    if (filtro.comprovante === 'a_pagar' && !aberta) return false
    if (filtro.comprovante === 'com' && (!tem || aberta)) return false
    if (filtro.comprovante === 'sem' && (tem || aberta)) return false
    if (filtro.grupoId && linha.grupoId !== filtro.grupoId) return false
    if (filtro.categoriaId && linha.despesa.categoriaId !== filtro.categoriaId) return false
    if (filtro.etapaId === 'geral' ? Boolean(linha.despesa.etapaId) : filtro.etapaId && linha.despesa.etapaId !== filtro.etapaId) return false
    if (filtro.mes) {
      if (mesDaDespesa(linha.despesa) !== filtro.mes) return false
    } else {
      if (filtro.de && linha.despesa.data < filtro.de) return false
      if (filtro.ate && linha.despesa.data > filtro.ate) return false
    }
    const texto = semAcento([linha.despesa.descricao, linha.despesa.recebedor, linha.despesa.observacao, linha.grupo, linha.categoria, linha.etapa].join(' '))
    return palavras.every((palavra) => texto.includes(palavra))
  })
}

// ---------------------------------------------------------------- contas a pagar

export type ContaComPrazo = { despesa: Despesa; dias: number }

/** As contas a pagar que a pessoa pode ver (o administrador todas; o engenheiro, as da obra dele conforme a opção), das mais urgentes às mais distantes. */
export function contasAPagar(base: BaseDados, usuarioId: string, hoje: string): ContaComPrazo[] {
  return base.despesas
    .filter((item) => contaAPagar(item) && item.vencimento && podeVerContaAPagar(base, usuarioId, item))
    .map((despesa) => ({ despesa, dias: diasParaOPrazo(despesa.vencimento!, hoje) }))
    .sort((a, b) => a.dias - b.dias || a.despesa.criadoEm.localeCompare(b.despesa.criadoEm))
}

/** O que pede atenção: vencidas, que vencem hoje e as que vencem em até 5 dias. */
export const contasEmAtencao = (base: BaseDados, usuarioId: string, hoje: string): ContaComPrazo[] =>
  contasAPagar(base, usuarioId, hoje).filter((item) => item.dias <= DIAS_DE_AVISO_DA_CONTA)

/** Como destacar a conta na lista: vermelha se já venceu, amarela se vence em até 5 dias (inclusive hoje), nada se ainda está longe. */
export function destaqueDaConta(dias: number): 'vencida' | 'proxima' | null {
  if (dias < 0) return 'vencida'
  return dias <= DIAS_DE_AVISO_DA_CONTA ? 'proxima' : null
}

/** "vence em 5 dias", "vence amanhã", "vence hoje", "vencida há 3 dias". */
export function textoDoVencimento(dias: number): string {
  if (dias < 0) return `vencida há ${-dias} ${dias === -1 ? 'dia' : 'dias'}`
  if (dias === 0) return 'vence hoje'
  if (dias === 1) return 'vence amanhã'
  return `vence em ${dias} dias`
}
