import { dadosFiscaisDaObra, impostoDaVenda } from '@/domain/regimeObra'
import { lancamentosDoResumo } from '@/domain/resumoDespesas'
import { comissaoDaVenda, situacaoDaVenda, tituloDaUnidade } from '@/domain/vendas'
import { obraConcluida, type BaseDados, type VendaUnidade } from '@/domain/tipos'

const centavos = (valor: number) => Math.round(valor * 100)
const reais = (cent: number) => cent / 100

/** Concretizada: a Caixa já pagou. Aguardando: contrato assinado, sem o pagamento. O resto ainda está à venda. */
export type SituacaoNoResultado = 'concretizada' | 'aguardando' | 'reservada' | 'a_venda'

export type ResultadoDaUnidade = {
  unidadeId: string
  titulo: string
  area: number
  /** Quanto da obra e do terreno cabe a esta unidade: sua área sobre a soma das áreas. */
  participacao: number
  situacao: SituacaoNoResultado
  /** O que a unidade soma ao resultado quando a Caixa pagar: venda menos imposto e custos da venda. Só nas que aguardam. */
  aConfirmar: number
  /** Valor da Caixa contratado. */
  receitaCaixa: number
  /** Valor extra do cliente, sem o que teve baixa sem pagamento. */
  receitaExtra: number
  /** Parcelas do extra que tiveram baixa sem pagamento: dinheiro combinado que não vai entrar. */
  perdaComInadimplencia: number
  /** Do contratado (Caixa + extra), o que já entrou. */
  recebido: number
  imposto: number
  rotuloDoImposto: string
  custoDaObra: number
  terreno: number
  /** Só na SPE: a parte desta unidade no administrativo da empresa, que existe só para a obra. */
  administrativo: number
  /** Custos da venda desta unidade: ITBI, cartório, Caixa, comissão (inclui a comissão prevista, ainda sem conta). */
  custosDaVenda: number
  resultado: number
  /** Resultado sobre a receita. Nulo quando não há receita. */
  margem: number | null
}

export type TotaisDoResultado = Omit<ResultadoDaUnidade, 'unidadeId' | 'titulo' | 'area' | 'participacao' | 'situacao' | 'aConfirmar' | 'rotuloDoImposto'> & { unidadesVendidas: number; unidades: number; unidadesAguardando: number; /** Alguma unidade ainda sem o pagamento da Caixa. */ parcial: boolean; lucroDasConcretizadas: number; /** Resultado das que ainda não se concretizaram: o custo que falta recuperar. */ resultadoDasDemais: number; margemDasConcretizadas: number | null; resultadoQuandoPagar: number; aPagar: number; /** Gasto depois da conclusão (retrabalho, garantia). Fica fora do custo da obra. */ posObra: number; /** Do pós-obra, o que a matriz paga depois da baixa da SPE. */ posObraDaMatriz: number; resultadoDepoisDoPosObra: number }

export type ResultadoDaObra =
  | { pronto: false; motivos: string[] }
  | { pronto: true; comTerreno: boolean; unidades: ResultadoDaUnidade[]; totais: TotaisDoResultado }

const ehTerreno = (base: BaseDados, categoriaId: string) => {
  const grupoId = base.categoriasDespesa.find((item) => item.id === categoriaId)?.grupoId
  return base.gruposDespesa.find((item) => item.id === grupoId)?.nome.trim().toLowerCase() === 'terreno'
}

/**
 * Resultado da obra e de cada apartamento. Só com a obra concluída e todas as unidades com área privativa.
 * A venda só entra depois que a Caixa paga. Assinada e sem pagamento, fica à parte, em `aConfirmar`, com o imposto e os custos dela.
 * Receita: valor da Caixa + valor extra (sem imposto). Imposto: só sobre o valor da Caixa (RET 1% ou 4% por venda; outras obras, percentual da obra).
 * Custo da obra (material, mão de obra, despesas da obra): dividido pela área privativa. Terreno e suas taxas: idem, só se `comTerreno`.
 * Pós-obra não entra no custo da obra nem no resultado por apartamento: aparece só nos totais, descontado em `resultadoDepoisDoPosObra`.
 * Na SPE, que é uma empresa aberta para esta obra, todo o administrativo dela entra no resultado, dividido pela área.
 * Custos de venda lançados na unidade vão só para ela. A comissão ainda sem conta entra como custo previsto.
 */
export function resultadoDaObra(base: BaseDados, obraId: string, comTerreno: boolean): ResultadoDaObra {
  const obra = base.obras.find((item) => item.id === obraId)
  if (!obra) return { pronto: false, motivos: ['Obra não encontrada.'] }
  const motivos: string[] = []
  if (!obraConcluida(obra)) motivos.push('A obra ainda não foi concluída. O resultado só aparece depois que ela for concluída.')
  const unidades = base.unidades.filter((item) => item.obraId === obraId)
  if (unidades.length === 0) motivos.push('A obra não tem unidades cadastradas.')
  const semArea = unidades.filter((item) => !(typeof item.area === 'number' && item.area > 0))
  if (semArea.length > 0) motivos.push(`Preencha a área privativa de: ${semArea.map(tituloDaUnidade).join(', ')}. Sem ela não dá para dividir o custo da obra.`)
  if (motivos.length > 0) return { pronto: false, motivos }

  const areaTotal = unidades.reduce((total, item) => total + item.area!, 0)
  const dados = dadosFiscaisDaObra(base, obraId)

  // Custos da obra: tudo o que o resumo da obra soma, menos o que já é custo direto de uma unidade.
  const lancamentos = lancamentosDoResumo(base, obraId)
  const diretas = base.despesas.filter((item) => item.obraId === obraId && item.unidadeId && !item.posObra)
  const centavosDeTerreno = lancamentos.filter((item) => ehTerreno(base, item.categoriaId)).reduce((total, item) => total + centavos(item.valor), 0)
  const centavosDeTodos = lancamentos.reduce((total, item) => total + centavos(item.valor), 0)
  const centavosDiretos = diretas.reduce((total, item) => total + centavos(item.valor), 0)
  const centavosPosObra = lancamentos.filter((item) => item.posObra && !ehTerreno(base, item.categoriaId)).reduce((total, item) => total + centavos(item.valor), 0)
  const centavosDaMatriz = obra.speBaixadaEm ? lancamentos.filter((item) => item.posObra && item.daMatriz && !ehTerreno(base, item.categoriaId)).reduce((total, item) => total + centavos(item.valor), 0) : 0
  const centavosDaObra = centavosDeTodos - centavosDeTerreno - centavosDiretos - centavosPosObra
  const spe = base.empresas.find((item) => item.id === obra.empresaDeVendasId && item.tipo === 'SPE')
  const doAdministrativo = spe ? base.despesas.filter((item) => !item.obraId && item.empresaId === spe.id) : []
  const centavosDoAdministrativo = doAdministrativo.reduce((total, item) => total + centavos(item.valor), 0)
  const aPagarCentavos = lancamentos.filter((item) => item.aPagar).reduce((total, item) => total + centavos(item.valor), 0)
    + doAdministrativo.filter((item) => item.situacao === 'a_pagar').reduce((total, item) => total + centavos(item.valor), 0)

  const lista: ResultadoDaUnidade[] = unidades.map((unidade): ResultadoDaUnidade => {
    const ativa: VendaUnidade | undefined = base.vendasUnidade.find((item) => item.unidadeId === unidade.id && !item.desistiuEm)
    const assinada = Boolean(ativa && ativa.valorCaixa && ativa.etapas.some((etapa) => etapa.chave === 'minuta'))
    const situacao: SituacaoNoResultado = ativa?.recebidoEm ? 'concretizada' : assinada ? 'aguardando' : ativa && situacaoDaVenda(ativa) === 'reservada' ? 'reservada' : 'a_venda'
    const venda = situacao === 'concretizada' || situacao === 'aguardando' ? ativa : undefined
    const participacao = unidade.area! / areaTotal
    const extra = venda?.extraDoCliente
    const caixa = centavos(venda?.valorCaixa ?? 0)
    const extraBruto = extra ? extra.parcelas.reduce((total, item) => total + centavos(item.valor), 0) : 0
    const baixado = extra ? extra.parcelas.filter((item) => item.baixa).reduce((total, item) => total + centavos(item.valor), 0) : 0
    const extraRecebido = extra ? extra.parcelas.filter((item) => item.recebidaEm).reduce((total, item) => total + centavos(item.valor), 0) : 0
    const imposto = impostoDaVenda(dados, venda?.aliquotaRet)
    const impostoCentavos = Math.round(caixa * imposto.percentual / 100)
    const despesasDaVenda = diretas.filter((item) => item.unidadeId === unidade.id).reduce((total, item) => total + centavos(item.valor), 0)
    const comissaoPrevista = venda && !(venda.comissaoDespesaId && base.despesas.some((item) => item.id === venda.comissaoDespesaId)) && venda.etapas.some((etapa) => etapa.chave === 'minuta') ? centavos(comissaoDaVenda(venda).total) : 0
    const custoDaObra = Math.round(centavosDaObra * participacao)
    const terreno = comTerreno ? Math.round(centavosDeTerreno * participacao) : 0
    const administrativo = Math.round(centavosDoAdministrativo * participacao)
    const aguardando = situacao === 'aguardando'
    // Enquanto a Caixa não paga, nada da venda entra: nem receita, nem imposto, nem os custos dela.
    const conta = (valor: number) => (aguardando ? 0 : valor)
    const custosDaVenda = conta(despesasDaVenda + comissaoPrevista)
    const receita = conta(caixa + extraBruto - baixado)
    const resultado = receita - conta(impostoCentavos) - custoDaObra - terreno - administrativo - custosDaVenda
    const aConfirmar = aguardando ? caixa + extraBruto - baixado - impostoCentavos - despesasDaVenda - comissaoPrevista : 0
    return {
      unidadeId: unidade.id, titulo: tituloDaUnidade(unidade), area: unidade.area!, participacao, situacao, aConfirmar: reais(aConfirmar),
      receitaCaixa: reais(conta(caixa)), receitaExtra: reais(conta(extraBruto - baixado)), perdaComInadimplencia: reais(conta(baixado)),
      recebido: reais(conta((venda?.recebidoEm ? caixa : 0) + extraRecebido)),
      imposto: reais(conta(impostoCentavos)), rotuloDoImposto: imposto.rotulo,
      custoDaObra: reais(custoDaObra), terreno: reais(terreno), administrativo: reais(administrativo), custosDaVenda: reais(custosDaVenda),
      resultado: reais(resultado), margem: receita > 0 ? Math.round((resultado / receita) * 1000) / 10 : null,
    }
  })
  lista.sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR', { numeric: true }))

  const soma = (campo: keyof Pick<ResultadoDaUnidade, 'receitaCaixa' | 'receitaExtra' | 'perdaComInadimplencia' | 'recebido' | 'imposto' | 'custoDaObra' | 'terreno' | 'administrativo' | 'custosDaVenda' | 'resultado'>) =>
    reais(lista.reduce((total, item) => total + centavos(item[campo]), 0))
  const receitaTotal = soma('receitaCaixa') + soma('receitaExtra')
  const resultado = soma('resultado')
  const somar = (itens: ResultadoDaUnidade[], valor: (item: ResultadoDaUnidade) => number) => itens.reduce((total, item) => total + centavos(valor(item)), 0)
  const concretizadas = lista.filter((item) => item.situacao === 'concretizada')
  const lucro = somar(concretizadas, (item) => item.resultado)
  const receitaDasConcretizadas = somar(concretizadas, (item) => item.receitaCaixa) + somar(concretizadas, (item) => item.receitaExtra)
  return {
    pronto: true, comTerreno, unidades: lista,
    totais: {
      receitaCaixa: soma('receitaCaixa'), receitaExtra: soma('receitaExtra'), perdaComInadimplencia: soma('perdaComInadimplencia'), recebido: soma('recebido'),
      imposto: soma('imposto'), custoDaObra: soma('custoDaObra'), terreno: soma('terreno'), administrativo: soma('administrativo'), custosDaVenda: soma('custosDaVenda'), resultado,
      margem: receitaTotal > 0 ? Math.round((resultado / receitaTotal) * 1000) / 10 : null,
      unidadesVendidas: concretizadas.length, unidades: lista.length,
      unidadesAguardando: lista.filter((item) => item.situacao === 'aguardando').length, parcial: concretizadas.length < lista.length,
      lucroDasConcretizadas: reais(lucro), resultadoDasDemais: reais(centavos(resultado) - lucro),
      margemDasConcretizadas: receitaDasConcretizadas > 0 ? Math.round((lucro / receitaDasConcretizadas) * 1000) / 10 : null,
      resultadoQuandoPagar: reais(centavos(resultado) + somar(lista, (item) => item.aConfirmar)), aPagar: reais(aPagarCentavos), posObra: reais(centavosPosObra), posObraDaMatriz: reais(centavosDaMatriz), resultadoDepoisDoPosObra: reais(centavos(resultado) - centavosPosObra),
    },
  }
}

/** Venda, custo (tudo o que sai dela), resultado e margem de um dos dois cenários. */
export type CenarioDoResultado = { venda: number; custo: number; resultado: number; margem: number | null }

export type ResultadoCompleto =
  | { pronto: false; motivos: string[] }
  | {
    pronto: true
    com: Extract<ResultadoDaObra, { pronto: true }>
    sem: Extract<ResultadoDaObra, { pronto: true }>
    cenarioCom: CenarioDoResultado
    cenarioSem: CenarioDoResultado
    temTerreno: boolean
    /** Custo da obra por m², sem terreno, imposto, vendas e pós-obra. Construído usa a área total da obra, com as áreas comuns. */
    m2Construido: { area: number; custo: number } | null
    m2Privativo: { area: number; custo: number }
  }

/** O resultado com e sem o terreno, lado a lado, e o custo da obra por m². */
export function resultadoCompleto(base: BaseDados, obraId: string): ResultadoCompleto {
  const com = resultadoDaObra(base, obraId, true)
  const sem = resultadoDaObra(base, obraId, false)
  if (!com.pronto) return com
  if (!sem.pronto) return sem
  const cenario = ({ totais }: Extract<ResultadoDaObra, { pronto: true }>): CenarioDoResultado => {
    const venda = reais(centavos(totais.receitaCaixa) + centavos(totais.receitaExtra))
    // No parcial, a margem do total engana: vale a das unidades concretizadas.
    return { venda, custo: reais(centavos(venda) - centavos(totais.resultado)), resultado: totais.resultado, margem: totais.parcial ? totais.margemDasConcretizadas : totais.margem }
  }
  const porArea = (area: number) => ({ area, custo: reais(Math.round(centavos(com.totais.custoDaObra) / area)) })
  const areaTotal = base.obras.find((item) => item.id === obraId)?.areaTotal ?? 0
  return {
    pronto: true, com, sem, cenarioCom: cenario(com), cenarioSem: cenario(sem), temTerreno: com.totais.terreno > 0,
    m2Construido: areaTotal > 0 ? porArea(areaTotal) : null,
    m2Privativo: porArea(com.unidades.reduce((total, item) => total + item.area, 0)),
  }
}
