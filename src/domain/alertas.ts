import { ROTULO_SITUACAO_SEMANA, diaDoAvanco, inicioDaSemana, situacaoDaSemana, somarDias } from '@/domain/avanco'
import { naoLidasPorObra } from '@/domain/conversas'
import { diariosNaoVistos } from '@/domain/diarioVisto'
import { DIAS_AVISO_PRAZO, pendenciasDeVisita, regrasDoUsuario } from '@/domain/avisos'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { antecedenciaDoDocumento, situacaoValidade, textoSituacaoValidade } from '@/domain/documentos'
import { etapasDaObra, situacaoEtapa } from '@/domain/etapas'
import { orcamentosDevolvidos, orcamentosParaAprovar, tituloDoOrcamento, totaisDoOrcamento } from '@/domain/orcamento'
import { alteracoesNaoVistas } from '@/domain/alteracoesParceiro'
import { parcelasDeCompraEmAtencao } from '@/domain/condicoesPagamento'
import { DIAS_DE_AVISO_DA_PARCELA_DE_SERVICO, contratosServicoSemAnexo, nomeDoContratadoServico, parcelasDeServicoEmAtencao, tituloDoContratoServico } from '@/domain/equipeTecnica'
import { DIAS_DE_AVISO_DA_CONTA, contasEmAtencao, despesasSemComprovante, destaqueDaConta, reembolsosPendentes, textoDoVencimento } from '@/domain/despesas'
import { DIAS_DE_AVISO_DA_PARCELA, DIAS_DE_AVISO_DO_PRAZO, avisosDeContratoNaoVistos, contratosComPrazoProximo, pagamentosSemComprovante, parcelasEmAtencao, contratosDevolvidos, contratosParaAprovar, contratosSemAnexo, textoDoPrazo, tituloDoContrato } from '@/domain/empreitadas'
import { estoqueInicialDevolvido, estoqueInicialParaAprovar } from '@/domain/estoqueInicial'
import { faltaNoCadastroDaObra, sinaisDeInicio } from '@/domain/lembretesDaObra'
import { cnpjsParaEncerrar, nomeDoCnpj } from '@/domain/regimeObra'
import { correcoesPedidasAoEngenheiro, entregasComCorrecaoParaConferir, diferencaDaNota, entregasComDiferenca, entregasParaConferirOValorDigitado, entregasSemAnexo, ROTULO_DOCUMENTO, valorPeloPedidoDaEntrega } from '@/domain/recebimentos'
import { gruposDePedidos, pedidosDevolvidos, pedidosParaAprovar, resumoDosDestinos, tituloDoPedido, totaisDoPedido, nomeDaPessoa } from '@/domain/pedidos'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { DIAS_DE_AVISO_DO_LAUDO, laudosParaAvisar } from '@/domain/vendas'
import { obraConcluida, type Acao, type BaseDados, type Modulo, type Obra, type Perfil, type Usuario } from '@/domain/tipos'

export type Alerta = { id: string; titulo: string; detalhe: string; rota: string; grave: boolean; /** Texto da etiqueta, no lugar de "Atrasado" ou "Atenção". */ rotulo?: string; /** Cor da etiqueta quando não é a padrão (vermelha ou amarela). */ tom?: 'lilas'; /** Desde quando pede atenção (aaaa-mm-dd ou data e hora ISO). A lista vai do mais novo para o mais antigo. */ quando: string; /** Conta a pagar: pinta a linha de amarelo (perto do vencimento) ou de vermelho (vencida). */ destaque?: 'proxima' | 'vencida' }

/** Alertas de prazo: nascem quando entram no período de aviso, ou no lançamento do registro, se ele veio depois. */
const maisRecente = (inicio: string, criadoEm?: string | null) => (criadoEm && criadoEm > inicio ? criadoEm : inicio)

/** O dia (aaaa-mm-dd) do alerta no fuso do aparelho. */
export function diaDoAlerta(quando: string): string {
  if (quando.length <= 10) return quando
  const data = new Date(quando)
  const dois = (n: number) => String(n).padStart(2, '0')
  return `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`
}

/** O que pede atenção hoje, só no que a pessoa tem permissão de ver. */
export function alertasDoUsuario(base: BaseDados, usuario: Usuario, perfil: Perfil, hoje: string): Alerta[] {
  const permite = (modulo: Modulo, acao: Acao, contexto?: { obraId?: string | null; tipoDocumentoId?: string | null }) =>
    pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, acao, contexto)
  const obras = obrasVisiveis(base, usuario, perfil)
  const alertas: Alerta[] = []

  for (const obra of obras) {
    if (permite('avanco', 'ver') && regrasDoUsuario(base, usuario.id).avanco.ligado) {
      const semana = situacaoDaSemana(base, obra, hoje)
      if (semana === 'pendente' || semana === 'hoje') {
        alertas.push({ id: `avanco-${obra.id}`, quando: inicioDoAvisoDeAvanco(obra, semana, hoje), titulo: ROTULO_SITUACAO_SEMANA[semana], detalhe: obra.nome, rota: `/andamento/${obra.id}/avanco`, grave: semana === 'pendente' })
      }
    }
    if (permite('etapas', 'ver')) {
      for (const etapa of etapasDaObra(base, obra.id)) {
        const situacao = situacaoEtapa(etapa, hoje)
        if (situacao === 'atrasada' && regrasDoUsuario(base, usuario.id).etapaAtrasada.ligado) {
          alertas.push({ id: `etapa-${etapa.id}`, quando: somarDias(etapa.previsaoTermino!, 1), titulo: `Etapa atrasada: ${etapa.nome}`, detalhe: `${obra.nome} · previsão ${formatarDataIso(etapa.previsaoTermino)}`, rota: `/andamento/${obra.id}/cronograma`, grave: true })
          continue
        }
        if (!etapa.previsaoTermino || etapa.dataConclusao || !regrasDoUsuario(base, usuario.id).etapaPrazo.ligado) continue
        const dias = Math.round((Date.parse(etapa.previsaoTermino) - Date.parse(hoje)) / 86_400_000)
        if (dias < 0 || dias > DIAS_AVISO_PRAZO) continue
        const quando = dias === 0 ? 'termina hoje' : `${dias === 1 ? 'falta' : 'faltam'} ${dias} ${dias === 1 ? 'dia' : 'dias'}`
        alertas.push({ id: `etapa-prazo-${etapa.id}`, quando: somarDias(etapa.previsaoTermino, -DIAS_AVISO_PRAZO), titulo: `Etapa perto do prazo: ${etapa.nome}`, detalhe: `${obra.nome} · ${quando} · previsão ${formatarDataIso(etapa.previsaoTermino)}`, rota: `/andamento/${obra.id}/cronograma`, grave: false })
      }
    }
  }

  for (const diario of diariosNaoVistos(base, usuario)) {
    const obra = obras.find((item) => item.id === diario.obraId)
    if (!obra) continue
    alertas.push({
      id: `diario-novo-${diario.id}`, quando: diario.criadoEm, rotulo: 'Novo', tom: 'lilas',
      titulo: `Novo diário de obra: ${obra.nome}`,
      detalhe: `${diario.autorNome} · ${formatarDataIso(diario.data)}`,
      rota: `/andamento/${obra.id}/diario/${diario.id}`,
      grave: false,
    })
  }

  if (permite('diario', 'ver') && regrasDoUsuario(base, usuario.id).posObra.ligado) {
    for (const obra of obras.filter(obraConcluida)) {
      for (const atendimento of base.atendimentosPosObra.filter((item) => item.obraId === obra.id && item.situacao !== 'resolvido')) {
        const dias = Math.max(0, Math.round((Date.parse(hoje) - Date.parse(atendimento.data)) / 86_400_000))
        alertas.push({
          id: `pos-obra-${atendimento.id}`, quando: atendimento.criadoEm,
          titulo: `Pós-obra em aberto: ${atendimento.local}`,
          detalhe: `${obra.nome} · ${atendimento.situacao === 'aberto' ? 'aberto' : 'em andamento'} há ${dias} ${dias === 1 ? 'dia' : 'dias'}`,
          rota: `/andamento/${obra.id}/pos-obra/${atendimento.id}`,
          grave: dias > 7,
        })
      }
    }
  }

  for (const entrada of estoqueInicialParaAprovar(base, usuario.id)) {
    alertas.push({
      id: `estoque-inicial-${entrada.id}`, quando: entrada.reenviadoEm ?? entrada.criadoEm, rotulo: 'Aprovar', tom: 'lilas',
      titulo: `Transferência de estoque a aprovar: ${entrada.nome}`,
      detalhe: [base.obras.find((obra) => obra.id === entrada.obraId)?.nome, `${entrada.quantidade} ${entrada.unidade.toLowerCase()}`, entrada.valorUnitario === null ? 'valor a definir' : '', entrada.origem ? `de ${entrada.origem}` : '', `pedido por ${entrada.pedidoPorNome}`, entrada.reenviadoEm ? `resposta: ${entrada.historico?.at(-1)?.texto ?? ''}` : ''].filter(Boolean).join(' · '),
      rota: `/andamento/${entrada.obraId}/estoque`, grave: false,
    })
  }
  for (const entrada of estoqueInicialDevolvido(base, usuario.id)) {
    alertas.push({
      id: `estoque-inicial-devolvido-${entrada.id}`, quando: entrada.decididoEm ?? entrada.criadoEm, titulo: `Transferência de estoque devolvida: ${entrada.nome}`,
      detalhe: [base.obras.find((obra) => obra.id === entrada.obraId)?.nome, entrada.motivo].filter(Boolean).join(' · '),
      rota: `/andamento/${entrada.obraId}/estoque`, grave: false,
    })
  }

  for (const pendencia of pendenciasDeVisita(base, usuario, perfil, hoje)) {
    alertas.push({ id: `${pendencia.chave}-${pendencia.obra.id}`, quando: somarDias(inicioDaSemana(hoje), regrasDoUsuario(base, usuario.id)[pendencia.chave].dia - 1), titulo: pendencia.titulo, detalhe: pendencia.detalhe, rota: `/andamento/${pendencia.obra.id}/diario`, grave: pendencia.chave !== 'nenhumaVisita' })
  }

  for (const documento of base.documentos) {
    const daEmpresa = documento.ambito === 'EMPRESA'
    const obra = obras.find((item) => item.id === documento.obraId)
    if (!daEmpresa && !obra) continue
    if (!permite(daEmpresa ? 'documentos_empresa' : 'documentos_obra', 'ver', { obraId: documento.obraId, tipoDocumentoId: documento.tipoDocumentoId })) continue
    const tipo = base.tiposDocumento.find((item) => item.id === documento.tipoDocumentoId)
    const situacao = situacaoValidade(documento.validade, antecedenciaDoDocumento(documento, tipo), hoje)
    if (situacao.situacao !== 'vencido' && situacao.situacao !== 'avisar') continue
    alertas.push({
      id: `documento-${documento.id}`, quando: situacao.situacao === 'vencido' ? somarDias(documento.validade!, 1) : somarDias(documento.validade!, -(antecedenciaDoDocumento(documento, tipo) ?? 0)),
      titulo: documento.titulo,
      detalhe: [obra?.nome ?? 'Empresa', textoSituacaoValidade(situacao)].filter(Boolean).join(' · '),
      rota: `/documentos/${documento.id}`,
      grave: situacao.situacao === 'vencido',
    })
  }

  for (const orcamento of orcamentosParaAprovar(base, usuario.id)) {
    const etapa = base.etapas.find((item) => item.id === orcamento.etapaId)
    const obra = base.obras.find((item) => item.id === orcamento.obraId)
    alertas.push({
      id: `orcamento-aprovar-${orcamento.id}`, quando: orcamento.enviadoEm ?? orcamento.atualizadoEm,
      titulo: `Orçamento aguardando aprovação: ${etapa?.nome ?? 'etapa'}`,
      detalhe: [obra?.nome, tituloDoOrcamento(orcamento.numero), orcamento.enviadoPorNome ? `enviado por ${orcamento.enviadoPorNome}` : '', formatarMoeda(totaisDoOrcamento(orcamento).total)].filter(Boolean).join(' · '),
      rota: '/orcamentos/aprovar',
      grave: false,
    })
  }
  for (const orcamento of orcamentosDevolvidos(base, usuario.id)) {
    const etapa = base.etapas.find((item) => item.id === orcamento.etapaId)
    const obra = base.obras.find((item) => item.id === orcamento.obraId)
    alertas.push({
      id: `orcamento-devolvido-${orcamento.id}`, quando: orcamento.decididoEm ?? orcamento.atualizadoEm, rotulo: 'Corrigir', tom: 'lilas',
      titulo: `Orçamento devolvido: ${etapa?.nome ?? 'etapa'}`,
      detalhe: [obra?.nome, tituloDoOrcamento(orcamento.numero), orcamento.motivoDevolucao ?? ''].filter(Boolean).join(' · '),
      rota: `/andamento/${orcamento.obraId}/orcamento/${orcamento.etapaId}/${orcamento.numero}`,
      grave: true,
    })
  }

  const nomeDoFornecedor = (id: string | null) => {
    const pessoa = base.pessoas.find((item) => item.id === id)
    return pessoa ? nomeDaPessoa(pessoa) : ''
  }
  for (const pedido of pedidosParaAprovar(base, usuario.id)) {
    alertas.push({
      id: `pedido-aprovar-${pedido.id}`, quando: pedido.enviadoEm ?? pedido.atualizadoEm,
      titulo: `Pedido de compra aguardando aprovação: ${tituloDoPedido(pedido.numero)}`,
      detalhe: [base.obras.find((item) => item.id === pedido.obraId)?.nome, nomeDoFornecedor(pedido.fornecedorId), pedido.enviadoPorNome ? `enviado por ${pedido.enviadoPorNome}` : '', formatarMoeda(totaisDoPedido(pedido).total)].filter(Boolean).join(' · '),
      rota: '/pedidos/aprovar',
      grave: false,
    })
  }
  for (const pedido of pedidosDevolvidos(base, usuario.id)) {
    alertas.push({
      id: `pedido-devolvido-${pedido.id}`, quando: pedido.decididoEm ?? pedido.atualizadoEm, rotulo: 'Corrigir', tom: 'lilas',
      titulo: `Pedido de compra devolvido: ${tituloDoPedido(pedido.numero)}`,
      detalhe: [base.obras.find((item) => item.id === pedido.obraId)?.nome, resumoDosDestinos(base, pedido.itens), pedido.motivoDevolucao ?? ''].filter(Boolean).join(' · '),
      rota: `/andamento/${pedido.obraId}/compras/${pedido.id}`,
      grave: true,
    })
  }

  for (const entrega of entregasSemAnexo(base, usuario.id)) {
    const pedido = gruposDePedidos(base, entrega.obraId).find((grupo) => grupo.numero === entrega.numeroPedido)?.vigente
    alertas.push({
      id: `recebimento-sem-anexo-${entrega.id}`, quando: entrega.criadoEm, rotulo: 'Anexar', tom: 'lilas',
      titulo: `Anexe o documento do recebimento: ${tituloDoPedido(entrega.numeroPedido)}`,
      detalhe: [base.obras.find((item) => item.id === entrega.obraId)?.nome, `${entrega.documento ? ROTULO_DOCUMENTO[entrega.documento] : 'Documento'} ${entrega.numeroDocumento}`, 'sem foto nem PDF anexado'].filter(Boolean).join(' · '),
      rota: pedido ? `/andamento/${entrega.obraId}/compras/${pedido.id}` : `/andamento/${entrega.obraId}/compras`,
      grave: true,
    })
  }

  for (const entrega of entregasComDiferenca(base, usuario.id)) {
    const pedido = gruposDePedidos(base, entrega.obraId).find((grupo) => grupo.numero === entrega.numeroPedido)?.vigente
    const diferenca = diferencaDaNota(entrega)
    alertas.push({
      id: `recebimento-diferenca-${entrega.id}`, quando: entrega.correcaoPedida?.semErro?.em ?? entrega.correcaoPedida?.em ?? entrega.criadoEm,
      rotulo: entrega.correcaoPedida && !entrega.correcaoPedida.semErro ? 'Aguardando' : 'Conferir',
      tom: 'lilas',
      titulo: entrega.correcaoPedida?.semErro ? `Engenheiro diz que a nota está certa: ${tituloDoPedido(entrega.numeroPedido)}` : `Nota com valor diferente: ${tituloDoPedido(entrega.numeroPedido)}`,
      detalhe: [
        base.obras.find((item) => item.id === entrega.obraId)?.nome, `${entrega.documento ? ROTULO_DOCUMENTO[entrega.documento] : 'Documento'} ${entrega.numeroDocumento}`,
        `${formatarMoeda(Math.abs(diferenca))} a ${diferenca > 0 ? 'mais' : 'menos'} que o pedido`,
        entrega.correcaoPedida?.semErro ? `${entrega.correcaoPedida.semErro.porNome}: ${entrega.correcaoPedida.semErro.texto}` : entrega.correcaoPedida ? 'correção pedida, aguardando o engenheiro' : '',
      ].filter(Boolean).join(' · '),
      rota: pedido ? `/andamento/${entrega.obraId}/compras/${pedido.id}` : `/andamento/${entrega.obraId}/compras`,
      grave: false,
    })
  }

  for (const entrega of correcoesPedidasAoEngenheiro(base, usuario.id)) {
    const pedido = gruposDePedidos(base, entrega.obraId).find((grupo) => grupo.numero === entrega.numeroPedido)?.vigente
    alertas.push({
      id: `recebimento-correcao-pedida-${entrega.id}`, quando: entrega.correcaoPedida!.em,
      rotulo: 'Corrigir',
      tom: 'lilas',
      titulo: `Correção pedida: ${tituloDoPedido(entrega.numeroPedido)}`,
      detalhe: [base.obras.find((item) => item.id === entrega.obraId)?.nome, `${entrega.documento ? ROTULO_DOCUMENTO[entrega.documento] : 'Documento'} ${entrega.numeroDocumento}`, `${entrega.correcaoPedida!.porNome}: ${entrega.correcaoPedida!.recado}`].filter(Boolean).join(' · '),
      rota: pedido ? `/andamento/${entrega.obraId}/compras/${pedido.id}` : `/andamento/${entrega.obraId}/compras`,
      grave: true,
    })
  }

  if (usuario.administradorGeral) {
    for (const obra of obras) {
      const sinais = sinaisDeInicio(base, obra, hoje)
      if (sinais.length) {
        alertas.push({
          id: `obra-comecou-${obra.id}`, quando: sinais.map((sinal) => sinal.desde).sort()[0]!, rotulo: 'Status', tom: 'lilas',
          titulo: `${obra.nome} parece ter começado: mude para Em execução`,
          detalhe: sinais.map((sinal) => sinal.texto).join(' · '),
          rota: `/obras/${obra.id}/editar`,
          grave: false,
        })
      }
      const falta = faltaNoCadastroDaObra(base, obra)
      if (falta.length) {
        alertas.push({
          id: `obra-cadastro-${obra.id}`, quando: obra.inicio && obra.inicio <= hoje ? obra.inicio : hoje, rotulo: 'Completar', tom: 'lilas',
          titulo: `Falta definir ${falta.join(' e ')}: ${obra.nome}`,
          detalhe: 'O pedido de compra e os contratos usam os dados da empresa responsável.',
          rota: `/obras/${obra.id}`,
          grave: false,
        })
      }
    }
  }

  for (const { obra, dados } of cnpjsParaEncerrar(base, usuario.id)) {
    alertas.push({
      id: `cnpj-obra-${obra.id}`, quando: base.vendasUnidade.filter((venda) => venda.obraId === obra.id).map((venda) => venda.recebidoEm ?? '').sort().at(-1) || hoje, rotulo: 'Encerrar', tom: 'lilas',
      titulo: dados.regime === 'spe' ? `Falta dar baixa na SPE: ${obra.nome}` : `Falta encerrar a filial do RET: ${obra.nome}`,
      detalhe: [dados.cnpjDaObra?.razaoSocial, dados.cnpjDaObra?.cnpj, `todas as unidades foram vendidas e o CNPJ da ${nomeDoCnpj(dados.regime)} segue ${dados.cnpjDaObra ? 'aberto' : 'sem informação'}`].filter(Boolean).join(' · '),
      rota: `/obras/${obra.id}?encerrar=cnpj`,
      grave: false,
    })
  }

  for (const { unidade, laudo, situacao } of laudosParaAvisar(base, usuario.id, hoje)) {
    const vencido = situacao === 'vencido'
    alertas.push({
      id: `laudo-${laudo.id}`, quando: maisRecente(vencido ? somarDias(laudo.validadeAte!, 1) : somarDias(laudo.validadeAte!, -DIAS_DE_AVISO_DO_LAUDO), laudo.atualizadoEm),
      rotulo: vencido ? 'Laudo vencido' : 'Laudo vencendo',
      titulo: `Apto ${unidade.numero}${unidade.bloco ? ` · bloco ${unidade.bloco}` : ''}: laudo da Caixa ${vencido ? 'vencido' : 'perto de vencer'}`,
      detalhe: [base.obras.find((item) => item.id === laudo.obraId)?.nome, `${vencido ? 'venceu' : 'vence'} em ${formatarDataIso(laudo.validadeAte)}`].filter(Boolean).join(' · '),
      rota: `/andamento/${laudo.obraId}/vendas/${unidade.id}`,
      grave: vencido,
    })
  }

  for (const entrega of entregasComCorrecaoParaConferir(base, usuario.id)) {
    const pedido = gruposDePedidos(base, entrega.obraId).find((grupo) => grupo.numero === entrega.numeroPedido)?.vigente
    const ultima = (entrega.correcoes ?? []).filter((correcao) => !correcao.conferidaEm).at(-1)
    alertas.push({
      id: `recebimento-corrigido-${entrega.id}`, quando: ultima?.em ?? entrega.corrigidoEm ?? entrega.criadoEm, rotulo: 'Conferir', tom: 'lilas',
      titulo: `Entrega corrigida: ${tituloDoPedido(entrega.numeroPedido)}`,
      detalhe: [base.obras.find((item) => item.id === entrega.obraId)?.nome, `${entrega.documento ? ROTULO_DOCUMENTO[entrega.documento] : 'Documento'} ${entrega.numeroDocumento}`, ultima ? `corrigida por ${ultima.porNome}` : ''].filter(Boolean).join(' · '),
      rota: pedido ? `/andamento/${entrega.obraId}/compras/${pedido.id}` : `/andamento/${entrega.obraId}/compras`,
      grave: false,
    })
  }

  for (const entrega of entregasParaConferirOValorDigitado(base, usuario.id)) {
    const pedido = gruposDePedidos(base, entrega.obraId).find((grupo) => grupo.numero === entrega.numeroPedido)?.vigente
    alertas.push({
      id: `recebimento-valor-digitado-${entrega.id}`, quando: entrega.criadoEm,
      rotulo: 'Conferir',
      tom: 'lilas',
      titulo: `Confira o valor da nota: ${tituloDoPedido(entrega.numeroPedido)}`,
      detalhe: [base.obras.find((item) => item.id === entrega.obraId)?.nome, `${entrega.documento ? ROTULO_DOCUMENTO[entrega.documento] : 'Documento'} ${entrega.numeroDocumento}`, `você digitou ${formatarMoeda(entrega.valorDocumento ?? 0)} e o pedido manda ${formatarMoeda(valorPeloPedidoDaEntrega(entrega))}`].filter(Boolean).join(' · '),
      rota: pedido ? `/andamento/${entrega.obraId}/compras/${pedido.id}` : `/andamento/${entrega.obraId}/compras`,
      grave: false,
    })
  }

  const nomeDaObra = (id: string) => base.obras.find((item) => item.id === id)?.nome
  const nomeDoEmpreiteiro = (id: string) => {
    const pessoa = base.pessoas.find((item) => item.id === id)
    return pessoa ? nomeDaPessoa(pessoa) : ''
  }
  const rotaDoContrato = (obraId: string, id: string) => `/andamento/${obraId}/mao-de-obra/contrato/${id}`
  for (const contrato of contratosParaAprovar(base, usuario.id)) {
    alertas.push({
      id: `contrato-aprovar-${contrato.id}`, quando: contrato.atualizadoEm, titulo: `Contrato de empreitada aguardando aprovação: ${tituloDoContrato(contrato.numero)}`,
      detalhe: [nomeDaObra(contrato.obraId), contrato.atividade, nomeDoEmpreiteiro(contrato.empreiteiroId), formatarMoeda(contrato.valor), contrato.criadoPorNome ? `enviado por ${contrato.criadoPorNome}` : ''].filter(Boolean).join(' · '),
      rota: rotaDoContrato(contrato.obraId, contrato.id), grave: false,
    })
  }
  for (const contrato of contratosDevolvidos(base, usuario.id)) {
    alertas.push({
      id: `contrato-devolvido-${contrato.id}`, quando: contrato.decididoEm ?? contrato.atualizadoEm, rotulo: 'Corrigir', tom: 'lilas', titulo: `Contrato de empreitada devolvido: ${tituloDoContrato(contrato.numero)}`,
      detalhe: [nomeDaObra(contrato.obraId), contrato.atividade, contrato.motivoDevolucao ?? ''].filter(Boolean).join(' · '),
      rota: rotaDoContrato(contrato.obraId, contrato.id), grave: true,
    })
  }
  for (const contrato of contratosSemAnexo(base, usuario.id)) {
    alertas.push({
      id: `contrato-sem-anexo-${contrato.id}`, quando: contrato.decididoEm ?? contrato.criadoEm, rotulo: 'Anexar', tom: 'lilas', titulo: `Anexe o contrato assinado: ${tituloDoContrato(contrato.numero)}`,
      detalhe: [nomeDaObra(contrato.obraId), contrato.atividade, nomeDoEmpreiteiro(contrato.empreiteiroId), 'sem foto nem PDF anexado'].filter(Boolean).join(' · '),
      rota: rotaDoContrato(contrato.obraId, contrato.id), grave: true,
    })
  }

  for (const { contrato, dias } of contratosComPrazoProximo(base, usuario.id, hoje)) {
    alertas.push({
      id: `contrato-prazo-${contrato.id}`, quando: maisRecente(somarDias(contrato.dataFim!, dias < 0 ? 1 : -DIAS_DE_AVISO_DO_PRAZO), contrato.decididoEm), titulo: `Empreitada ${textoDoPrazo(dias)}: ${tituloDoContrato(contrato.numero)}`,
      detalhe: [nomeDaObra(contrato.obraId), contrato.atividade, nomeDoEmpreiteiro(contrato.empreiteiroId), `prazo ${formatarDataIso(contrato.dataFim)}`].filter(Boolean).join(' · '),
      rota: rotaDoContrato(contrato.obraId, contrato.id), grave: dias < 0,
    })
  }
  for (const item of parcelasEmAtencao(base, usuario.id, hoje)) {
    const quando = item.dias < 0 ? `atrasada há ${-item.dias} ${item.dias === -1 ? 'dia' : 'dias'}` : item.dias === 0 ? 'vence hoje' : item.dias === 1 ? 'vence amanhã' : `vence em ${item.dias} dias`
    alertas.push({
      id: `parcela-${item.contrato.id}-${item.parcela.id}`, quando: maisRecente(somarDias(item.parcela.data, item.dias < 0 ? 1 : -DIAS_DE_AVISO_DA_PARCELA), item.contrato.decididoEm), titulo: `Parcela ${quando}: ${item.parcela.rotulo} · ${tituloDoContrato(item.contrato.numero)}`,
      detalhe: [nomeDaObra(item.contrato.obraId), item.contrato.atividade, nomeDoEmpreiteiro(item.contrato.empreiteiroId), `falta pagar ${formatarMoeda(item.falta)}`, `prevista para ${formatarDataIso(item.parcela.data)}`].filter(Boolean).join(' · '),
      rota: '/contas-a-pagar', grave: item.dias < 0,
    })
  }
  for (const { contrato, aviso } of avisosDeContratoNaoVistos(base, usuario.id)) {
    alertas.push({
      id: `contrato-aviso-${aviso.id}`, quando: aviso.em, titulo: `${aviso.tipo === 'conclusao' ? 'Empreitada concluída' : aviso.tipo === 'cronograma' ? 'Cronograma de pagamento alterado' : 'Prazo da empreitada alterado'}: ${tituloDoContrato(contrato.numero)}`,
      detalhe: [nomeDaObra(contrato.obraId), contrato.atividade, nomeDoEmpreiteiro(contrato.empreiteiroId), `${aviso.porNome}: ${aviso.texto}`].filter(Boolean).join(' · '),
      rota: rotaDoContrato(contrato.obraId, contrato.id), grave: false,
    })
  }

  for (const pagamento of pagamentosSemComprovante(base, usuario.id)) {
    const contrato = base.contratosEmpreitada.find((item) => item.id === pagamento.contratoId)
    if (!contrato) continue
    alertas.push({
      id: `pagamento-sem-comprovante-${pagamento.id}`, quando: pagamento.criadoEm, rotulo: 'Anexar', tom: 'lilas', titulo: `Pagamento sem comprovante: ${tituloDoContrato(contrato.numero)}`,
      detalhe: [nomeDaObra(contrato.obraId), contrato.atividade, nomeDoEmpreiteiro(contrato.empreiteiroId), `${formatarMoeda(pagamento.valor)} em ${formatarDataIso(pagamento.data)}`].filter(Boolean).join(' · '),
      rota: rotaDoContrato(contrato.obraId, contrato.id), grave: true,
    })
  }

  for (const { despesa, dias } of contasEmAtencao(base, usuario.id, hoje)) {
    alertas.push({
      id: `conta-a-pagar-${despesa.id}`, quando: maisRecente(somarDias(despesa.vencimento ?? despesa.data, dias < 0 ? 1 : dias === 0 ? 0 : -DIAS_DE_AVISO_DA_CONTA), despesa.criadoEm), titulo: `Conta ${textoDoVencimento(dias)}: ${despesa.descricao}`,
      detalhe: [despesa.obraId ? nomeDaObra(despesa.obraId) : 'Empresa', formatarMoeda(despesa.valor), `vencimento ${formatarDataIso(despesa.vencimento ?? despesa.data)}`].filter(Boolean).join(' · '),
      // Quem dá baixa vai ao Contas a pagar; o engenheiro, que só consulta, à despesa.
      rota: usuario.administradorGeral ? '/contas-a-pagar' : `/andamento/${despesa.obraId}/despesas/${despesa.id}`, grave: dias <= 0, destaque: destaqueDaConta(dias) ?? undefined,
    })
  }
  for (const item of parcelasDeServicoEmAtencao(base, usuario.id, hoje)) {
    alertas.push({
      id: `servico-parcela-${item.contrato.id}-${item.parcela.id}`, quando: maisRecente(somarDias(item.parcela.data, item.dias < 0 ? 1 : -DIAS_DE_AVISO_DA_PARCELA_DE_SERVICO), item.contrato.criadoEm),
      titulo: `${item.dias < 0 ? 'Parcela atrasada' : 'Parcela da equipe técnica'}: ${nomeDoContratadoServico(base, item.contrato)}`,
      detalhe: [nomeDaObra(item.contrato.obraId), tituloDoContratoServico(item.contrato.numero), item.parcela.rotulo, `${formatarMoeda(item.falta)} em ${formatarDataIso(item.parcela.data)}`].filter(Boolean).join(' · '),
      rota: '/contas-a-pagar', grave: item.dias < 0,
    })
  }
  for (const item of parcelasDeCompraEmAtencao(base, usuario.id, hoje)) {
    alertas.push({
      id: `compra-parcela-${item.plano.id}-${item.parcela.id}`, quando: maisRecente(item.parcela.naEntrega ? '' : somarDias(item.parcela.data, item.situacao === 'atrasada' ? 1 : -DIAS_DE_AVISO_DA_PARCELA), item.pedido.decididoEm),
      titulo: `${item.situacao === 'atrasada' ? 'Parcela de material atrasada' : 'Parcela de material a pagar'}: ${nomeDoFornecedor(item.pedido.fornecedorId)}`,
      detalhe: [nomeDaObra(item.plano.obraId), tituloDoPedido(item.plano.numeroPedido), item.parcela.rotulo, `${formatarMoeda(item.falta)}${item.parcela.naEntrega ? ' na entrega' : ` em ${formatarDataIso(item.parcela.data)}`}`].filter(Boolean).join(' · '),
      rota: '/contas-a-pagar', grave: item.situacao === 'atrasada',
    })
  }
  for (const contrato of contratosServicoSemAnexo(base, usuario.id)) {
    alertas.push({
      id: `servico-sem-contrato-${contrato.id}`, quando: contrato.criadoEm, rotulo: 'Anexar', tom: 'lilas', titulo: `Anexe o contrato assinado: ${nomeDoContratadoServico(base, contrato)}`,
      detalhe: [nomeDaObra(contrato.obraId), tituloDoContratoServico(contrato.numero)].filter(Boolean).join(' · '),
      rota: `/andamento/${contrato.obraId}/equipe/${contrato.id}`, grave: false,
    })
  }
  for (const despesa of reembolsosPendentes(base, usuario.id)) {
    alertas.push({
      id: `reembolso-${despesa.id}`, quando: despesa.criadoEm, titulo: `Reembolsar ${despesa.pagoPorEngenheiro?.nome ?? 'o engenheiro'}: ${despesa.descricao}`,
      detalhe: [despesa.obraId ? nomeDaObra(despesa.obraId) : 'Empresa', formatarMoeda(despesa.valor), `pago em ${formatarDataIso(despesa.data)}`].filter(Boolean).join(' · '),
      rota: '/contas-a-pagar', grave: false,
    })
  }
  for (const despesa of despesasSemComprovante(base, usuario.id)) {
    alertas.push({
      id: `despesa-sem-comprovante-${despesa.id}`, quando: despesa.baixaEm ?? despesa.criadoEm, rotulo: 'Anexar', tom: 'lilas', titulo: `Despesa sem comprovante: ${despesa.descricao}`,
      detalhe: [despesa.obraId ? nomeDaObra(despesa.obraId) : 'Empresa', `${formatarMoeda(despesa.valor)} em ${formatarDataIso(despesa.data)}`].filter(Boolean).join(' · '),
      rota: despesa.obraId ? `/andamento/${despesa.obraId}/despesas/${despesa.id}` : `/empresa/despesas/${despesa.id}`, grave: true,
    })
  }

  for (const alteracao of alteracoesNaoVistas(base, usuario.id)) {
    alertas.push({
      id: `parceiro-modificado-${alteracao.id}`, quando: alteracao.em, titulo: `Parceiro modificado: ${alteracao.pessoaNome}`,
      detalhe: `${alteracao.porNome} alterou: ${alteracao.mudancas.join('; ')}`, rota: `/cadastros/pessoas/${alteracao.pessoaId}`, grave: false,
    })
  }

  for (const item of naoLidasPorObra(base, usuario.id)) {
    alertas.push({
      id: `conversa-${item.obraId}`, quando: item.ultima, titulo: `${item.total} ${item.total === 1 ? 'mensagem nova' : 'mensagens novas'}`,
      detalhe: [base.obras.find((obra) => obra.id === item.obraId)?.nome, item.remetentes.join(', ')].filter(Boolean).join(' · '),
      rota: `/andamento/${item.obraId}/conversas`, grave: false,
    })
  }

  // Só pela data: o mais novo em cima. Nada nasce no futuro.
  const agora = `${hoje}T23:59:59`
  return alertas.map((alerta) => (alerta.quando > agora ? { ...alerta, quando: agora } : alerta)).sort((a, b) => b.quando.localeCompare(a.quando))
}

/** Quando o alerta de avanço da semana passou a aparecer. */
function inicioDoAvisoDeAvanco(obra: Obra, semana: 'pendente' | 'hoje', hoje: string): string {
  const prazo = somarDias(inicioDaSemana(hoje), diaDoAvanco(obra) - 1)
  if (semana === 'hoje') return hoje
  return hoje > prazo ? somarDias(prazo, 1) : inicioDaSemana(hoje)
}
