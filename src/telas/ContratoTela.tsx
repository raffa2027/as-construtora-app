import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { formatarDataIso, formatarMoeda, formatarNumero, interpretarData, interpretarNumero, mascararValor } from '@/domain/datas'
import { atividadesOrdenadas, chaveDaAtividade, podeCadastrarAtividade, salvarAtividade } from '@/domain/atividades'
import { dividirIgualmente } from '@/domain/condicoesPagamento'
import {
  anexarAoPagamento, parcelasTravadas, reajustarCombinado, removerAnexoDoPagamento,
  gerarCronograma, parcelasDoContrato, ROTULO_SITUACAO_PARCELA, type EntradaParcela,
  alterarPrazoContrato, anexarAoContrato, aprovarContrato, avisosDeContratoNaoVistos, concluirContrato, contratosDaObra, diasParaOPrazo, marcarAvisoDeContratoVisto, reabrirContrato, textoDoPrazo, devolverContrato, empreitadasOrcadas, excluirContrato, excluirPagamentoEmpreitada, podeAprovarContrato,
  podePagarEmpreitada, podeProporContrato, podeVerContratos, removerAnexoContrato, salvarContrato, tituloDoContrato,
} from '@/domain/empreitadas'
import { relogioReal } from '@/domain/operacoes'
import { nomeDaPessoa } from '@/domain/pedidos'
import type { ArquivoRevisao, BaseDados, ContratoEmpreitada } from '@/domain/tipos'
import { EscolherAnexo, LinhaDeAnexo, VisorDeAnexo } from '@/telas/RecebimentosTelas'
import { EtiquetasDoContrato } from '@/telas/etiquetasDoContrato'
import { semGritar } from '@/domain/nomes'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoValor, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Etiqueta } from '@/ui/lista'
import { Quadro, Secao } from '@/ui/quadro'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

function textoDoValor(valor: number): string {
  return mascararValor(String(Math.round(valor * 100)))
}

/** Um contrato de empreitada (ou o formulário de um novo): dados, aprovação, contrato assinado em anexo e pagamentos. */
export function ContratoDeEmpreitada({ obraId, contratoId }: { obraId: string; contratoId: string }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  if (!podeVerContratos(base, usuario.id, obraId)) return <SemPermissao />
  const novo = contratoId === 'novo'
  const contrato = novo ? null : base.contratosEmpreitada.find((item) => item.id === contratoId && item.obraId === obraId) ?? null
  if (!novo && !contrato) return <Tela titulo="Contrato"><Faixa tom="erro" texto="Contrato não encontrado." /></Tela>
  return <Formulario key={contrato?.id ?? 'novo'} base={base} obraId={obraId} contrato={contrato} />
}

function Formulario({ base, obraId, contrato }: { base: BaseDados; obraId: string; contrato: ContratoEmpreitada | null }) {
  const formulario = useFormulario()
  const usuario = formulario.usuario!
  const router = useRouter()
  const aprova = podeAprovarContrato(base, usuario.id, obraId)
  const propoe = podeProporContrato(base, usuario.id, obraId)
  const editavel = contrato ? aprova || (propoe && contrato.situacao !== 'aprovado') : aprova || propoe
  const [etapaId, setEtapaId] = useState<string | null>(contrato?.etapaId ?? null)
  const [orcadaId, setOrcadaId] = useState<string | null>(contrato?.orcamentoEmpreitadaId ?? null)
  const [atividadeId, setAtividadeId] = useState<string | null>(contrato?.atividadeId ?? null)
  // Contrato de antes do banco de atividades: o texto antigo vira o detalhe.
  const [detalhe, setDetalhe] = useState(contrato ? contrato.detalhe || (contrato.atividadeId ? '' : contrato.atividade) : '')
  const [novaAtividade, setNovaAtividade] = useState<string | null>(null)
  const [empreiteiroId, setEmpreiteiroId] = useState<string | null>(contrato?.empreiteiroId ?? null)
  const [valor, setValor] = useState(contrato ? textoDoValor(contrato.valor) : '')
  const [data, setData] = useState(formatarDataIso(contrato?.data ?? relogio.agora().slice(0, 10)))
  const [dataFim, setDataFim] = useState(formatarDataIso(contrato?.dataFim))
  const [prazo, setPrazo] = useState<'prorrogar' | 'concluir' | null>(null)
  // Contrato já salvo abre com os assuntos fechados; o devolvido abre nos dados, para corrigir.
  const [abertas, setAbertas] = useState<string[]>(contrato?.situacao === 'devolvido' ? ['dados'] : [])
  const aberta = (secao: string) => abertas.includes(secao)
  const alternar = (secao: string) => () => setAbertas((atual) => (atual.includes(secao) ? atual.filter((item) => item !== secao) : [...atual, secao]))
  const [novoPrazo, setNovoPrazo] = useState('')
  const [motivoPrazo, setMotivoPrazo] = useState('')
  const [dataConclusao, setDataConclusao] = useState(formatarDataIso(relogio.agora().slice(0, 10)))
  const [observacao, setObservacao] = useState(contrato?.observacao ?? '')
  const [anexos, setAnexos] = useState<ArquivoRevisao[]>([])
  const [devolvendo, setDevolvendo] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [reajustando, setReajustando] = useState(false)
  const [reajuste, setReajuste] = useState<{ id: string; rotulo: string; valor: string; data: string; travada: boolean }[]>([])
  const [reajusteFim, setReajusteFim] = useState('')
  const [reajusteMotivo, setReajusteMotivo] = useState('')
  type LinhaForm = { id?: string; rotulo: string; valor: string; data: string }
  const [parcelas, setParcelas] = useState<LinhaForm[]>((contrato?.parcelas ?? []).map((item) => ({ id: item.id, rotulo: item.rotulo, valor: textoDoValor(item.valor), data: formatarDataIso(item.data) })))
  const [sinalValor, setSinalValor] = useState('')
  const [sinalPct, setSinalPct] = useState('')
  const [quantidade, setQuantidade] = useState('')
  const [primeira, setPrimeira] = useState('')
  const [erroCronograma, setErroCronograma] = useState<string | null>(null)

  const etapas = base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem)
  const orcadas = empreitadasOrcadas(base, obraId).filter((item) => item.etapa.id === etapaId)
  const empreiteiros = base.pessoas.filter((item) => item.papeis.includes('EMPREITEIRO'))
  const atividades = atividadesOrdenadas(base).filter((item) => !item.inativo || item.id === contrato?.atividadeId)
  const faz = (pessoaId: string | null, id: string | null) => Boolean(pessoaId && id && base.pessoas.find((item) => item.id === pessoaId)?.atividadeIds?.includes(id))
  const quemFaz = atividadeId ? empreiteiros.filter((item) => item.atividadeIds?.includes(atividadeId)) : []
  // Contrato antigo: o empreiteiro que já estava nele continua aparecendo, para dar para ver e corrigir.
  const empreiteirosNaLista = empreiteiroId && !quemFaz.some((item) => item.id === empreiteiroId) && empreiteiroId === contrato?.empreiteiroId
    ? [...quemFaz, ...empreiteiros.filter((item) => item.id === empreiteiroId)]
    : quemFaz

  const nomeDaAtividade = base.atividadesEmpreitada.find((item) => item.id === atividadeId)?.nome ?? ''
  const nenhumaExecuta = empreiteiros.length > 0 && Boolean(atividadeId) && quemFaz.length === 0
  const mensagemSemEmpreiteiro = empreiteiros.length === 0
    ? 'Nenhum empreiteiro cadastrado. Cadastre em Parceiros, com o tipo Empreiteiro.'
    : !atividadeId ? 'Escolha primeiro a atividade do contrato.'
      : `Nenhum empreiteiro executa "${nomeDaAtividade}". Inclua esta atividade no cadastro do empreiteiro, em Parceiros, ou escolha outra atividade.`

  function escolherAtividade(id: string | null) {
    setAtividadeId(id)
    // O empreiteiro só fica se executa a nova atividade.
    if (empreiteiroId && !faz(empreiteiroId, id)) setEmpreiteiroId(null)
  }
  const linha = contrato ? contratosDaObra(base, obraId).find((item) => item.contrato.id === contrato.id) ?? null : null
  const lista = '/andamento/' + obraId + '/mao-de-obra'

  function escolherOrcada(id: string | null) {
    setOrcadaId(id)
    const escolhida = orcadas.find((item) => item.empreitadaId === id)
    if (!escolhida) return
    // Atividade que está no cadastro leva só o detalhe; texto livre antigo vira o detalhe.
    const doCadastro = base.atividadesEmpreitada.some((item) => chaveDaAtividade(item.nome) === chaveDaAtividade(escolhida.atividade))
    if (!detalhe.trim()) setDetalhe(escolhida.detalhe || (doCadastro ? '' : escolhida.atividade))
    let alvo = atividadeId
    if (!alvo) {
      const igual = base.atividadesEmpreitada.find((item) => !item.inativo && chaveDaAtividade(item.nome) === chaveDaAtividade(escolhida.atividade))
      if (igual) {
        alvo = igual.id
        setAtividadeId(igual.id)
      }
    }
    if (!valor) setValor(textoDoValor(escolhida.valor))
    if (!empreiteiroId && escolhida.empreiteiroId && faz(escolhida.empreiteiroId, alvo)) setEmpreiteiroId(escolhida.empreiteiroId)
  }

  function entrada() {
    const iso = interpretarData(data)
    const fim = interpretarData(dataFim)
    const numero = interpretarNumero(valor)
    return {
      etapaId: etapaId ?? '', atividadeId: atividadeId ?? '', detalhe, empreiteiroId: empreiteiroId ?? '', valor: typeof numero === 'number' ? numero : 0, data: iso && iso !== 'invalida' ? iso : '', dataFim: fim === 'invalida' ? 'invalida' : fim ?? '',
      observacao, orcamentoEmpreitadaId: orcadaId, anexos, parcelas: parcelasDoForm(),
    }
  }

  function parcelasDoForm(): EntradaParcela[] {
    return parcelas.map((item) => {
      const iso = interpretarData(item.data)
      const numero = interpretarNumero(item.valor)
      return { id: item.id, rotulo: item.rotulo, valor: typeof numero === 'number' ? numero : 0, data: iso && iso !== 'invalida' ? iso : '' }
    })
  }

  const totalNumero = (() => {
    const numero = interpretarNumero(valor)
    return typeof numero === 'number' ? numero : 0
  })()
  const somaParcelas = parcelasDoForm().reduce((soma, item) => soma + item.valor, 0)
  const jaTemPagamentoNaParcela = Boolean(contrato && base.pagamentosEmpreitada.some((item) => item.contratoId === contrato.id && item.parcelaId))

  function mudarSinalValor(texto: string) {
    setSinalValor(texto)
    const numero = interpretarNumero(texto)
    setSinalPct(typeof numero === 'number' && totalNumero > 0 ? formatarNumero((numero / totalNumero) * 100) : '')
  }

  function mudarSinalPct(texto: string) {
    setSinalPct(texto)
    const numero = interpretarNumero(texto)
    setSinalValor(typeof numero === 'number' && totalNumero > 0 ? mascararValor(String(Math.round(((numero / 100) * totalNumero) * 100))) : '')
  }

  /** Reparte o valor do contrato igualmente entre as parcelas (a última leva os centavos), mantendo as datas. */
  function dividirIgual() {
    const partes = dividirIgualmente(totalNumero, parcelas.length)
    if (partes.length === 0) return
    setParcelas((atual) => atual.map((linha, posicao) => ({ ...linha, valor: textoDoValor(partes[posicao]!) })))
  }

  function gerar() {
    const sinal = interpretarNumero(sinalValor)
    const iso = interpretarData(data)
    const primeiraIso = interpretarData(primeira)
    const resultado = gerarCronograma(
      totalNumero, typeof sinal === 'number' ? sinal : 0, quantidade.trim() ? Number(quantidade) : 0, primeiraIso && primeiraIso !== 'invalida' ? primeiraIso : '', iso && iso !== 'invalida' ? iso : '',
    )
    if (!resultado.ok) {
      setErroCronograma(resultado.erro)
      return
    }
    setErroCronograma(null)
    setParcelas(resultado.parcelas.map((item) => ({ rotulo: item.rotulo, valor: textoDoValor(item.valor), data: formatarDataIso(item.data) })))
  }

  async function salvar() {
    if (!contrato && anexos.length === 0) {
      const sim = await confirmar('Salvar sem o contrato assinado?', 'A foto ou o PDF do contrato é importante. Se salvar agora sem ele, você receberá um alerta até anexar.', 'Salvar sem anexo', 'Voltar e anexar')
      if (!sim) return
    }
    const resultado = salvarContrato(base, usuario.id, obraId, contrato?.id ?? null, entrada(), relogio)
    await formulario.executar(resultado, lista)
  }

  async function cadastrarAtividade() {
    const resultado = salvarAtividade(base, usuario.id, { nome: novaAtividade ?? '' }, relogio.novoId)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok && resultado.id) {
      escolherAtividade(resultado.id)
      setNovaAtividade(null)
    }
  }

  async function aprovar() {
    if (!contrato) return
    await formulario.executar(aprovarContrato(base, usuario.id, contrato.id, relogio), lista)
  }

  async function devolver() {
    if (!contrato) return
    const resultado = devolverContrato(base, usuario.id, contrato.id, motivo, relogio)
    await formulario.executar(resultado, resultado.ok ? lista : 'ficar')
  }

  async function excluir() {
    if (!contrato) return
    const sim = await confirmar('Excluir este contrato?', 'O contrato e os anexos deixam de existir. Só é possível se não houver pagamentos.', 'Excluir', 'Cancelar')
    if (!sim) return
    await formulario.executar(excluirContrato(base, usuario.id, contrato.id), lista)
  }

  async function anexar(arquivos: ArquivoRevisao[]) {
    if (!contrato) return
    await formulario.executar(anexarAoContrato(base, usuario.id, contrato.id, arquivos, relogio), 'ficar')
  }

  async function removerAnexo(anexoId: string) {
    if (!contrato) return
    const sim = await confirmar('Remover este anexo?', 'O documento deixa de ficar guardado neste contrato.', 'Remover', 'Cancelar')
    if (!sim) return
    await formulario.executar(removerAnexoContrato(base, usuario.id, contrato.id, anexoId), 'ficar')
  }

  async function mudarPrazo() {
    if (!contrato) return
    const iso = interpretarData(novoPrazo)
    const resultado = alterarPrazoContrato(base, usuario.id, contrato.id, iso && iso !== 'invalida' ? iso : '', motivoPrazo, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) {
      setPrazo(null)
      setNovoPrazo('')
      setMotivoPrazo('')
    }
  }

  async function concluir() {
    if (!contrato) return
    const iso = interpretarData(dataConclusao)
    const resultado = concluirContrato(base, usuario.id, contrato.id, iso && iso !== 'invalida' ? iso : '', relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setPrazo(null)
  }

  async function reabrir() {
    if (!contrato) return
    const sim = await confirmar('Reabrir esta empreitada?', 'Ela volta a ficar em andamento e o alerta de prazo volta a valer.', 'Reabrir', 'Cancelar')
    if (!sim) return
    await formulario.executar(reabrirContrato(base, usuario.id, contrato.id, relogio), 'ficar')
  }

  function abrirReajuste() {
    if (!contrato) return
    const travadas = parcelasTravadas(base, contrato)
    setReajuste(contrato.parcelas.map((item) => ({ id: item.id, rotulo: item.rotulo, valor: textoDoValor(item.valor), data: formatarDataIso(item.data), travada: travadas.includes(item.id) })))
    setReajusteFim(formatarDataIso(contrato.dataFim))
    setReajusteMotivo('')
    setReajustando(true)
    formulario.setErro(null)
  }

  async function salvarReajuste() {
    if (!contrato) return
    const fim = interpretarData(reajusteFim)
    const resultado = reajustarCombinado(
      base, usuario.id, contrato.id,
      {
        parcelas: reajuste.map((item) => {
          const iso = interpretarData(item.data)
          const numero = interpretarNumero(item.valor)
          return { id: item.id, rotulo: item.rotulo, valor: typeof numero === 'number' ? numero : 0, data: iso && iso !== 'invalida' ? iso : '' }
        }),
        dataFim: fim && fim !== 'invalida' ? fim : undefined,
      },
      reajusteMotivo, relogio,
    )
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok) setReajustando(false)
  }

  async function anexarComprovante(pagamentoId: string, arquivos: ArquivoRevisao[]) {
    await formulario.executar(anexarAoPagamento(base, usuario.id, pagamentoId, arquivos, relogio), 'ficar')
  }

  async function removerComprovante(pagamentoId: string, anexoId: string) {
    const sim = await confirmar('Remover este comprovante?', 'O arquivo deixa de ficar guardado neste pagamento.', 'Remover', 'Cancelar')
    if (!sim) return
    await formulario.executar(removerAnexoDoPagamento(base, usuario.id, pagamentoId, anexoId), 'ficar')
  }

  async function excluirPagamento(id: string) {
    const sim = await confirmar('Excluir este pagamento?', 'O valor deixa de contar como pago no contrato e no orçado × realizado.', 'Excluir', 'Cancelar')
    if (!sim) return
    await formulario.executar(excluirPagamentoEmpreitada(base, usuario.id, id), 'ficar')
  }

  if (!contrato && !editavel) return <SemPermissao />
  const pessoaDoContrato = base.pessoas.find((item) => item.id === contrato?.empreiteiroId)
  const nomeDoEmpreiteiro = pessoaDoContrato ? nomeDaPessoa(pessoaDoContrato) : ''

  return (
    <Tela titulo={contrato ? tituloDoContrato(contrato.numero) : 'Novo contrato'} subtitulo={semGritar(base.obras.find((item) => item.id === obraId)?.nome ?? '')} tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 8 }}>
        {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {contrato && linha ? (
          <Quadro titulo={[nomeDoEmpreiteiro, contrato.atividade].filter(Boolean).join(' · ')} direita={<EtiquetasDoContrato contrato={contrato} falta={linha.falta} />}>
            {contrato.detalhe ? <Text style={estilos.detalhe}>{contrato.detalhe}</Text> : null}
            <View style={estilos.linha}>
              <View style={estilos.valor}><Text style={estilos.legenda}>Contrato</Text><Text style={estilos.numero}>{formatarMoeda(contrato.valor)}</Text></View>
              <View style={estilos.valor}><Text style={estilos.legenda}>Pago</Text><Text style={estilos.numero}>{formatarMoeda(linha.pago)}</Text></View>
              <View style={estilos.valor}>
                <Text style={estilos.legenda}>{linha.falta < 0 ? 'Acima' : 'Falta'}</Text>
                <Text style={[estilos.numero, linha.falta < 0 && { color: tema.perigo }]}>{formatarMoeda(Math.abs(linha.falta))}</Text>
              </View>
            </View>
            {linha.falta < 0 ? <View style={{ flexDirection: 'row' }}><Etiqueta texto="Pago acima do contrato" tom="ruim" /></View> : null}
            <Text style={estilos.detalhe}>
              {contrato.dataFim ? `${formatarDataIso(contrato.data)} a ${formatarDataIso(contrato.dataFim)}` : `Início ${formatarDataIso(contrato.data)} · sem data final`}
              {contrato.situacao === 'aprovado' && contrato.dataFim && !contrato.concluidaEm ? ` · ${textoDoPrazo(diasParaOPrazo(contrato.dataFim, relogio.agora().slice(0, 10)))}` : ''}
            </Text>
            <Text style={estilos.detalhe}>
              Proposto por {contrato.criadoPorNome} em {formatarDataIso(contrato.criadoEm.slice(0, 10))}
              {contrato.decididoPorNome && contrato.situacao === 'aprovado' ? ` · aprovado por ${contrato.decididoPorNome}` : ''}
            </Text>
            {contrato.concluidaEm ? <Text style={estilos.detalhe}>Concluída em {formatarDataIso(contrato.concluidaEm)} por {contrato.concluidaPorNome}.{linha.falta > 0.004 ? ' O saldo continua a pagar.' : ''}</Text> : null}
            {contrato.situacao === 'devolvido' ? <Faixa tom="alerta" texto={`Devolvido por ${contrato.decididoPorNome ?? 'administrador'}: ${contrato.motivoDevolucao ?? ''}. Corrija e salve para enviar de novo.`} /> : null}
            {contrato.situacao === 'aguardando' && !aprova ? <Faixa texto="Aguardando a aprovação do administrador. Enquanto isso, você ainda pode corrigir os dados." /> : null}
            {aprova && contrato.situacao === 'aguardando' ? (
              <View style={{ gap: 8 }}>
                <Botao rotulo="Aprovar contrato" onPress={() => void aprovar()} desabilitado={formulario.salvando} testID="aprovar-contrato" />
                {devolvendo ? (
                  <View style={{ gap: 8 }}>
                    <Campo rotulo="Motivo da devolução" valor={motivo} onChange={setMotivo} multilinha erro={formulario.erros.motivo} />
                    <Botao rotulo="Devolver ao engenheiro" variante="secundario" onPress={() => void devolver()} desabilitado={formulario.salvando} />
                  </View>
                ) : <Botao rotulo="Devolver para corrigir" variante="secundario" onPress={() => setDevolvendo(true)} />}
              </View>
            ) : null}
            {avisosDeContratoNaoVistos(base, usuario.id, contrato.id).map(({ aviso }) => (
              <View key={aviso.id} style={estilos.pagamento}>
                <Text style={estilos.nomePagamento}>{aviso.porNome} · {formatarDataIso(aviso.em.slice(0, 10))}</Text>
                <Text style={estilos.detalhe}>{aviso.texto}</Text>
                <Botao pequeno rotulo="Marcar como visto" variante="secundario" onPress={() => void formulario.executar(marcarAvisoDeContratoVisto(base, usuario.id, contrato.id, aviso.id, relogio), 'ficar')} testID={`visto-${aviso.id}`} />
              </View>
            ))}
            {prazo === 'concluir' ? (
              <View style={{ gap: 10 }}>
                <CampoData rotulo="Data da conclusão" valor={dataConclusao} onChange={setDataConclusao} erro={formulario.erros.conclusao} />
                <Botao rotulo="Marcar como concluída" onPress={() => void concluir()} desabilitado={formulario.salvando} testID="concluir-empreitada" />
                <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setPrazo(null)} />
              </View>
            ) : null}
            {contrato.situacao === 'aprovado' && !contrato.concluidaEm && prazo !== 'concluir' && (propoe || aprova) ? (
              <Botao rotulo="Marcar como concluída" onPress={() => { setPrazo('concluir'); formulario.setErro(null) }} testID="abrir-conclusao" />
            ) : null}
          </Quadro>
        ) : null}

        <CaixaDosDados recolhivel={Boolean(contrato)} aberta={aberta('dados')} onAlternar={alternar('dados')}>
          <Seletor rotulo="Etapa" valor={etapaId} opcoes={etapas.map((etapa) => ({ valor: etapa.id, rotulo: etapa.nome }))} onChange={(id) => { setEtapaId(id); setOrcadaId(null) }} erro={formulario.erros.etapa} editavel={editavel && !(linha && linha.pago > 0)} />
          {editavel && etapaId && orcadas.length > 0 ? (
            <Seletor
              rotulo="Empreitada do orçamento (referência, opcional)" valor={orcadaId} permitirVazio rotuloVazio="Nenhuma"
              opcoes={orcadas.map((item) => ({ valor: item.empreitadaId, rotulo: [item.atividade, item.detalhe, formatarMoeda(item.valor)].filter(Boolean).join(' · ') }))}
              onChange={escolherOrcada} dica="Só para comparar com o orçado. O valor do contrato é o que foi combinado com o empreiteiro."
            />
          ) : null}
          <Seletor rotulo="Atividade contratada" valor={atividadeId} opcoes={atividades.map((item) => ({ valor: item.id, rotulo: item.nome }))} onChange={escolherAtividade} erro={formulario.erros.atividade} editavel={editavel} dica={atividades.length === 0 ? 'Nenhuma atividade cadastrada. Cadastre uma nova abaixo.' : undefined} />
          {editavel && nenhumaExecuta ? <Faixa tom="alerta" texto={mensagemSemEmpreiteiro} /> : null}
          {editavel && podeCadastrarAtividade(base, usuario.id) ? (
            novaAtividade === null ? (
              <Botao pequeno rotulo="Cadastrar nova atividade" variante="secundario" onPress={() => { setNovaAtividade(''); formulario.setErro(null) }} />
            ) : (
              <View style={{ gap: 8 }}>
                <Campo rotulo="Nome da nova atividade" valor={novaAtividade} onChange={setNovaAtividade} erro={formulario.erros.nome} />
                <Botao pequeno rotulo="Salvar atividade" onPress={() => void cadastrarAtividade()} desabilitado={formulario.salvando} />
                <Botao pequeno rotulo="Cancelar" variante="fantasma" onPress={() => setNovaAtividade(null)} />
              </View>
            )
          ) : null}
          <Campo rotulo="Detalhe (opcional)" valor={detalhe} onChange={setDetalhe} dica="Por exemplo: alvenaria do bloco B." editavel={editavel} />
          <Seletor
            rotulo="Empreiteiro" valor={empreiteiroId} opcoes={empreiteirosNaLista.map((pessoa) => ({ valor: pessoa.id, rotulo: nomeDaPessoa(pessoa) }))} onChange={setEmpreiteiroId}
            erro={formulario.erros.empreiteiro} editavel={editavel}
            mensagemVazia={mensagemSemEmpreiteiro}
            dica={empreiteiros.length > 0 && atividadeId && empreiteiroId && !faz(empreiteiroId, atividadeId)
              ? 'Este empreiteiro não executa esta atividade. Escolha outro ou inclua a atividade no cadastro dele, em Parceiros.' : undefined}
          />
          <CampoValor rotulo="Valor combinado (R$)" valor={valor} onChange={setValor} erro={formulario.erros.valor} editavel={editavel} />
          <View style={estilos.lado}>
            <View style={{ flex: 1 }}><CampoData rotulo="Data de início" valor={data} onChange={setData} erro={formulario.erros.data} editavel={editavel} /></View>
            <View style={{ flex: 1 }}><CampoData rotulo="Final (opcional)" valor={dataFim} onChange={setDataFim} erro={formulario.erros.dataFim} editavel={editavel && !(contrato?.concluidaEm && !aprova)} /></View>
          </View>
          <Text style={estilos.detalhe}>Até quando a empreitada deve terminar. O app avisa 5 dias antes.</Text>
          <Campo rotulo="Observação (opcional)" valor={observacao} onChange={setObservacao} multilinha editavel={editavel} />
          {editavel || parcelas.length > 0 ? (
            <View style={estilos.subpainel}>
              <Text style={estilos.titulo}>Combinado de pagamento (opcional)</Text>
              <Text style={estilos.detalhe}>Sinal e parcelas semanais. Sem combinado, o contrato aceita pagamentos livres, até o valor do contrato.</Text>
              {editavel && !jaTemPagamentoNaParcela ? (
                <View style={{ gap: 8 }}>
                  <CampoValor rotulo="Sinal (R$, opcional)" valor={sinalValor} onChange={mudarSinalValor} />
                  <Campo rotulo="Sinal (% do contrato, opcional)" valor={sinalPct} onChange={mudarSinalPct} teclado="decimal-pad" dica="Preencha em reais ou em porcentagem: o outro é calculado." />
                  <Campo rotulo="Número de parcelas semanais" valor={quantidade} onChange={(texto) => setQuantidade(texto.replace(/\D/g, '').slice(0, 3))} teclado="number-pad" />
                  <CampoData rotulo="Data da primeira parcela" valor={primeira} onChange={setPrimeira} dica="As outras caem a cada 7 dias." />
                  {erroCronograma ? <Faixa tom="erro" texto={erroCronograma} /> : null}
                  <Botao pequeno rotulo={parcelas.length > 0 ? 'Gerar o cronograma de novo' : 'Gerar cronograma'} variante="secundario" onPress={gerar} testID="gerar-cronograma" />
                </View>
              ) : null}
              {parcelas.map((item, indice) => (
                <View key={item.id ?? `${item.rotulo}-${indice}`} style={estilos.pagamento}>
                  <Text style={estilos.nomePagamento}>{item.rotulo}</Text>
                  <CampoData rotulo="Data prevista" valor={item.data} onChange={(texto) => setParcelas((atual) => atual.map((linha, posicao) => (posicao === indice ? { ...linha, data: texto } : linha)))} editavel={editavel} />
                  <CampoValor rotulo="Valor (R$)" valor={item.valor} onChange={(texto) => setParcelas((atual) => atual.map((linha, posicao) => (posicao === indice ? { ...linha, valor: texto } : linha)))} editavel={editavel} semRolar />
                </View>
              ))}
              {parcelas.length > 0 ? (
                <Faixa
                  tom={Math.abs(somaParcelas - totalNumero) < 0.005 ? undefined : 'alerta'}
                  texto={Math.abs(somaParcelas - totalNumero) < 0.005 ? `As parcelas somam ${formatarMoeda(somaParcelas)}, o valor do contrato.` : `As parcelas somam ${formatarMoeda(somaParcelas)} e o contrato ${formatarMoeda(totalNumero)}: ${somaParcelas < totalNumero ? 'faltam' : 'sobram'} ${formatarMoeda(Math.abs(totalNumero - somaParcelas))}.`}
                />
              ) : null}
              {editavel && parcelas.length > 1 && !jaTemPagamentoNaParcela ? <Botao pequeno rotulo="Dividir igualmente" variante="secundario" onPress={dividirIgual} testID="dividir-igualmente" /> : null}
              {editavel && parcelas.length > 0 && !jaTemPagamentoNaParcela ? <Botao pequeno rotulo="Tirar o combinado" variante="fantasma" onPress={() => setParcelas([])} /> : null}
              {formulario.erros.parcelas ? <Text style={{ color: tema.perigo }}>{formulario.erros.parcelas}</Text> : null}
            </View>
          ) : null}
          {!contrato ? (
            <View style={{ gap: 6 }}>
              <Text style={estilos.titulo}>Contrato assinado</Text>
              <Text style={estilos.detalhe}>Foto ou PDF do contrato. Se ainda não tiver, pode anexar depois: você receberá um alerta até anexar.</Text>
              {anexos.map((anexo, indice) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${indice}`} anexo={anexo} onRemover={() => setAnexos((atual) => atual.filter((_, posicao) => posicao !== indice))} />)}
              <EscolherAnexo aoEscolher={(arquivos) => setAnexos((atual) => [...atual, ...arquivos])} desabilitado={formulario.salvando} />
            </View>
          ) : null}
          {editavel ? (
            <Botao
              rotulo={!contrato ? (aprova ? 'Salvar contrato' : 'Enviar para aprovação') : aprova ? 'Salvar correção' : 'Salvar e enviar para aprovação'}
              onPress={() => void salvar()} desabilitado={formulario.salvando} testID="salvar-contrato"
            />
          ) : null}
        </CaixaDosDados>

        {contrato ? (
          <Secao
            titulo="Contrato assinado" aberta={aberta('assinado')} onAlternar={alternar('assinado')}
            detalhe={contrato.anexos.length === 0 ? 'falta anexar' : `${contrato.anexos.length} ${contrato.anexos.length === 1 ? 'anexo' : 'anexos'}`}
            alerta={contrato.anexos.length === 0}
          >
            {contrato.anexos.length === 0 ? <Etiqueta texto="Sem contrato anexado" tom="ruim" /> : null}
            {contrato.anexos.map((anexo) => (
              <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => router.push(`/andamento/${obraId}/mao-de-obra/anexo/${anexo.id}`)} onRemover={aprova ? () => void removerAnexo(anexo.id) : undefined} />
            ))}
            {propoe || aprova ? <EscolherAnexo aoEscolher={(arquivos) => void anexar(arquivos)} desabilitado={formulario.salvando} /> : null}
          </Secao>
        ) : null}

        {contrato && linha && contrato.situacao === 'aprovado' ? (
          <Secao
            titulo="Pagamentos" aberta={aberta('pagamentos')} onAlternar={alternar('pagamentos')}
            detalhe={linha.pagamentos.some((item) => item.anexos.length === 0) ? 'falta comprovante' : `${linha.pagamentos.length} ${linha.pagamentos.length === 1 ? 'feito' : 'feitos'}`}
            alerta={linha.pagamentos.some((item) => item.anexos.length === 0)}
          >
            {parcelasDoContrato(base, contrato, relogio.agora().slice(0, 10)).map((item) => (
              <View key={item.parcela.id} style={estilos.pagamento}>
                <View style={estilos.linha}>
                  <Text style={[estilos.nomePagamento, { flex: 1 }]}>{item.parcela.rotulo} · {formatarMoeda(item.parcela.valor)}</Text>
                  <Etiqueta texto={ROTULO_SITUACAO_PARCELA[item.situacao]} tom={item.situacao === 'paga' ? 'bom' : item.situacao === 'atrasada' ? 'ruim' : 'neutro'} />
                </View>
                <Text style={estilos.detalhe}>Prevista para {formatarDataIso(item.parcela.data)}{item.pago > 0 ? ` · pago ${formatarMoeda(item.pago)}` : ''}{item.falta > 0.004 && item.pago > 0 ? ` · falta ${formatarMoeda(item.falta)}` : ''}</Text>
              </View>
            ))}
            {linha.pagamentos.length === 0 ? <Text style={estilos.detalhe}>Nenhum pagamento registrado.</Text> : null}
            {linha.pagamentos.map((pagamento) => (
              <View key={pagamento.id} style={estilos.pagamento}>
                <View style={estilos.linha}>
                  <Text style={[estilos.nomePagamento, { flex: 1 }]}>{formatarMoeda(pagamento.valor)} · {formatarDataIso(pagamento.data)}{pagamento.parcelaId ? ` · ${contrato.parcelas.find((item) => item.id === pagamento.parcelaId)?.rotulo ?? 'parcela'}` : contrato.parcelas.length > 0 ? ' · avulso' : ''}</Text>
                  {podePagarEmpreitada(base, usuario.id, obraId) ? <Pressable accessibilityRole="button" accessibilityLabel="Excluir pagamento" hitSlop={8} onPress={() => void excluirPagamento(pagamento.id)}><Text style={estilos.remover}>Excluir</Text></Pressable> : null}
                </View>
                <Text style={estilos.detalhe}>registrado por {pagamento.criadoPorNome}{pagamento.observacao ? ` · ${pagamento.observacao}` : ''}</Text>
                {pagamento.anexos.length === 0 ? <View style={{ flexDirection: 'row' }}><Etiqueta texto="Sem comprovante" tom="ruim" /></View> : null}
                {pagamento.anexos.map((anexo) => (
                  <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => router.push(`/andamento/${obraId}/mao-de-obra/anexo/${anexo.id}`)} onRemover={podePagarEmpreitada(base, usuario.id, obraId) ? () => void removerComprovante(pagamento.id, anexo.id) : undefined} />
                ))}
                {podePagarEmpreitada(base, usuario.id, obraId) ? <EscolherAnexo aoEscolher={(arquivos) => void anexarComprovante(pagamento.id, arquivos)} desabilitado={formulario.salvando} /> : null}
              </View>
            ))}
            <Text style={estilos.detalhe}>{podePagarEmpreitada(base, usuario.id, obraId) ? 'Os pagamentos são registrados em Contas a pagar, no Financeiro.' : 'Os pagamentos são registrados pelo administrador.'}</Text>
          </Secao>
        ) : null}

        {contrato && contrato.situacao === 'aprovado' && (propoe || aprova) && (!contrato.concluidaEm || aprova) ? (
          <Secao titulo="Prazo e reajuste" aberta={aberta('prazo')} onAlternar={alternar('prazo')}>
            {prazo === 'prorrogar' ? (
              <View style={{ gap: 10 }}>
                <CampoData rotulo="Nova data final" valor={novoPrazo} onChange={setNovoPrazo} erro={formulario.erros.dataFim} />
                <Campo rotulo="Motivo da mudança" valor={motivoPrazo} onChange={setMotivoPrazo} multilinha erro={formulario.erros.motivo} dica="Por exemplo: chuva, falta de material." />
                <Botao rotulo="Salvar novo prazo" onPress={() => void mudarPrazo()} desabilitado={formulario.salvando} testID="salvar-prazo" />
                <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setPrazo(null)} />
              </View>
            ) : null}
            {prazo !== 'prorrogar' && (!contrato.concluidaEm || aprova) ? (
              <Botao pequeno rotulo={contrato.dataFim ? 'Alterar o prazo' : 'Definir o prazo'} variante="secundario" onPress={() => { setPrazo('prorrogar'); setNovoPrazo(formatarDataIso(contrato.dataFim)); formulario.setErro(null) }} testID="alterar-prazo" />
            ) : null}
            {contrato.concluidaEm && aprova ? <Botao pequeno rotulo="Reabrir a empreitada" variante="secundario" onPress={() => void reabrir()} /> : null}
            {contrato.parcelas.length > 0 && (!contrato.concluidaEm || aprova) ? (
              <View style={{ gap: 10 }}>
            {!reajustando ? (
              <>
                <Text style={estilos.detalhe}>Mude a data ou o valor das parcelas ainda não pagas, e a data final, se for o caso. O administrador é avisado de cada reajuste.</Text>
                <Botao pequeno rotulo="Reajustar parcelas" variante="secundario" onPress={abrirReajuste} testID="reajustar-combinado" />
              </>
            ) : (
              <View style={{ gap: 10 }}>
                {reajuste.map((item, indice) => (
                  <View key={item.id} style={estilos.pagamento}>
                    <Text style={estilos.nomePagamento}>{item.rotulo}{item.travada ? ' · já tem pagamento, não muda' : ''}</Text>
                    <CampoData rotulo="Data prevista" valor={item.data} onChange={(texto) => setReajuste((atual) => atual.map((linhaAtual, posicao) => (posicao === indice ? { ...linhaAtual, data: texto } : linhaAtual)))} editavel={!item.travada} />
                    <CampoValor semRolar rotulo="Valor (R$)" valor={item.valor} onChange={(texto) => setReajuste((atual) => atual.map((linhaAtual, posicao) => (posicao === indice ? { ...linhaAtual, valor: texto } : linhaAtual)))} editavel={!item.travada} />
                  </View>
                ))}
                {(() => {
                  const soma = reajuste.reduce((total, item) => total + (typeof interpretarNumero(item.valor) === 'number' ? (interpretarNumero(item.valor) as number) : 0), 0)
                  const fecha = Math.abs(soma - contrato.valor) < 0.005
                  return <Faixa tom={fecha ? undefined : 'alerta'} texto={fecha ? `As parcelas somam ${formatarMoeda(soma)}, o valor do contrato.` : `As parcelas somam ${formatarMoeda(soma)} e o contrato ${formatarMoeda(contrato.valor)}: ${soma < contrato.valor ? 'faltam' : 'sobram'} ${formatarMoeda(Math.abs(contrato.valor - soma))}.`} />
                })()}
                <CampoData rotulo="Data final (opcional)" valor={reajusteFim} onChange={setReajusteFim} erro={formulario.erros.dataFim} />
                <Campo rotulo="Motivo do reajuste" valor={reajusteMotivo} onChange={setReajusteMotivo} multilinha erro={formulario.erros.motivo} dica="Por exemplo: chuva, adiantamento combinado." />
                {formulario.erros.parcelas ? <Text style={{ color: tema.perigo }}>{formulario.erros.parcelas}</Text> : null}
                <Botao rotulo="Salvar reajuste" onPress={() => void salvarReajuste()} desabilitado={formulario.salvando} testID="salvar-reajuste" />
                <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setReajustando(false)} />
              </View>
            )}
              </View>
            ) : null}
          </Secao>
        ) : null}

        {contrato && contrato.avisos.length > 0 ? (
          <Secao titulo="Histórico" detalhe={String(contrato.avisos.length)} aberta={aberta('historico')} onAlternar={alternar('historico')}>
            {contrato.avisos.slice().reverse().map((aviso) => <Text key={aviso.id} style={estilos.detalhe}>{formatarDataIso(aviso.em.slice(0, 10))} · {aviso.porNome}: {aviso.texto}</Text>)}
          </Secao>
        ) : null}

        {contrato && aprova ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Excluir contrato" hitSlop={8} onPress={() => void excluir()}><Text style={estilos.remover}>Excluir contrato</Text></Pressable>
        ) : null}
      </View>
    </Tela>
  )
}

/** No contrato novo o formulário fica aberto; depois de salvo, vira um assunto que abre ao tocar. */
function CaixaDosDados({ recolhivel, aberta, onAlternar, children }: { recolhivel: boolean; aberta: boolean; onAlternar: () => void; children: ReactNode }) {
  if (!recolhivel) return <Quadro titulo="Dados do contrato">{children}</Quadro>
  return <Secao titulo="Dados do contrato" aberta={aberta} onAlternar={onAlternar}>{children}</Secao>
}

export function VerAnexoDoContrato({ obraId, anexoId }: { obraId: string; anexoId: string }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  const contrato = base.contratosEmpreitada.find((item) => item.obraId === obraId && item.anexos.some((anexo) => anexo.id === anexoId))
  const pagamento = contrato ? undefined : base.pagamentosEmpreitada.find((item) => item.obraId === obraId && item.anexos.some((anexo) => anexo.id === anexoId))
  const dono = contrato ?? base.contratosEmpreitada.find((item) => item.id === pagamento?.contratoId)
  return (
    <VisorDeAnexo
      anexo={(contrato?.anexos ?? pagamento?.anexos)?.find((item) => item.id === anexoId)}
      subtitulo={dono ? `${tituloDoContrato(dono.numero)} · ${dono.atividade}${pagamento ? ' · comprovante de pagamento' : ''}` : ''}
      permitido={podeVerContratos(base, usuario.id, obraId)}
    />
  )
}

const estilos = estilosDoTema(() => ({
  subpainel: { borderWidth: 1, borderColor: tema.fio, borderRadius: 10, padding: 10, gap: 8 },
  lado: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  valor: { flex: 1, gap: 2 },
  legenda: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  numero: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  pagamento: { gap: 2, borderTopWidth: 1, borderTopColor: tema.borda, paddingTop: 8 },
  nomePagamento: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  remover: { ...tipografia.titulo, color: tema.perigo, fontSize: 14 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textDecorationLine: 'underline' },
}))
