import { atendimentosDaObra } from '@/domain/posObra'
import { AbasDeDespesas } from '@/telas/AbasDeDespesas'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { categoriasParaLancar, gruposOrdenados } from '@/domain/categoriasDespesa'
import { formatarDataIso, formatarMoeda, interpretarData, interpretarNumero, mascararValor } from '@/domain/datas'
import { diasParaOPrazo } from '@/domain/empreitadas'
import {
  anexarADespesa, contaAPagar, darBaixa, desfazerBaixa, desfazerReembolso, definirLimiteMensal, definirVisaoDasContas, limiteMensalDoEngenheiro, reembolsar, reembolsoPendente, usadoNoMes, destaqueDaConta, podeVerContaAPagar, visaoDasContas, type VisaoDasContas, despesasDaObra, dispensarComprovante, excluirDespesa, filtrarDespesas, podeCorrigirDespesaEm, podeLancarDespesaEm, podeVerDespesasEm,
  mesDaDespesa, mesesComDespesa, textoDoVencimento, nomeDoMes, removerAnexoDaDespesa, salvarDespesa, somarMeses, tituloDaDespesa, ultimaDaCategoria, despesaDoMesNaCategoria, type FiltroDeDespesas,
} from '@/domain/despesas'
import { itensDoMenuDaObra } from '@/domain/menu'
import { semGritar } from '@/domain/nomes'
import { relogioReal } from '@/domain/operacoes'
import { obrasVisiveis } from '@/domain/permissoes'
import type { ArquivoRevisao, BaseDados, Despesa } from '@/domain/tipos'
import { EscolherAnexo, LinhaDeAnexo, VisorDeAnexo } from '@/telas/RecebimentosTelas'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, CampoValor, Faixa, RolarParaOTopoQuando, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { confirmar } from '@/ui/confirmar'
import { Etiqueta, Filtros } from '@/ui/lista'
import { Quadro, Secao } from '@/ui/quadro'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

const valorParaCampo = (valor: number) => mascararValor(String(Math.round(valor * 100)))

/** Formulário de despesa: serve para lançar (com anexos) e para o administrador corrigir. */
function FormularioDespesa({ base, obraId, despesa, aoConcluir, aoCancelar }: { base: BaseDados; obraId: string | null; despesa?: Despesa; aoConcluir: (id: string) => void; aoCancelar: () => void }) {
  const formulario = useFormulario()
  const usuario = formulario.usuario
  const [categoriaId, setCategoriaId] = useState<string | null>(despesa?.categoriaId ?? null)
  const [grupoEscolhido, setGrupoEscolhido] = useState<string | null>(base.categoriasDespesa.find((item) => item.id === despesa?.categoriaId)?.grupoId ?? null)
  const [descricao, setDescricao] = useState(despesa ? (despesa.detalhe ?? despesa.descricao) : '')
  // Sem escolha do mês, ele acompanha a data da despesa.
  const [mesEscolhido, setMesEscolhido] = useState<string | null>(despesa ? mesDaDespesa(despesa) : null)
  const [valor, setValor] = useState(despesa ? valorParaCampo(despesa.valor) : '')
  const [data, setData] = useState(despesa && !contaAPagar(despesa) ? formatarDataIso(despesa.data) : '')
  const [aPagar, setAPagar] = useState(despesa ? contaAPagar(despesa) : false)
  // Ao lançar, nada vem marcado: quem lança tem de dizer se já pagou ou se é a pagar, para não registrar como paga uma conta que não foi.
  const [situacaoEscolhida, setSituacaoEscolhida] = useState(Boolean(despesa))
  const [pagoPeloEngenheiro, setPagoPeloEngenheiro] = useState(Boolean(despesa?.pagoPorEngenheiro))
  const [pagadorId, setPagadorId] = useState<string | null>(despesa?.pagoPorEngenheiro?.id ?? null)
  const [vencimento, setVencimento] = useState(despesa?.vencimento ? formatarDataIso(despesa.vencimento) : '')
  const [parcelas, setParcelas] = useState('1')
  const [linhasDeParcela, setLinhasDeParcela] = useState<{ vencimento: string; valor: string }[]>([])
  const [recebedor, setRecebedor] = useState(despesa?.recebedor ?? '')
  const [etapaId, setEtapaId] = useState<string | null>(despesa?.etapaId ?? null)
  const [atendimentoId, setAtendimentoId] = useState<string | null>(despesa?.atendimentoId ?? null)
  const [observacao, setObservacao] = useState(despesa?.observacao ?? '')
  const [anexos, setAnexos] = useState<ArquivoRevisao[]>([])
  if (!usuario) return null
  const etapas = base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem)
  const atendimentosPosObra = obraId ? atendimentosDaObra(base, obraId) : []
  const grupos = gruposOrdenados(base)
  const lancaveis = categoriasParaLancar(base, obraId ? 'obra' : 'empresa')
  const opcoesGrupo = grupos.filter((grupo) => lancaveis.some((item) => item.grupo.id === grupo.id) || grupo.id === grupoEscolhido).map((grupo) => ({ valor: grupo.id, rotulo: grupo.nome }))
  const opcoesCategoria = lancaveis.filter((item) => item.grupo.id === grupoEscolhido).map(({ categoria }) => ({ valor: categoria.id, rotulo: categoria.nome }))
  if (despesa && grupoEscolhido === base.categoriasDespesa.find((item) => item.id === despesa.categoriaId)?.grupoId && !opcoesCategoria.some((item) => item.valor === despesa.categoriaId)) {
    const atual = base.categoriasDespesa.find((item) => item.id === despesa.categoriaId)
    if (atual) opcoesCategoria.push({ valor: atual.id, rotulo: atual.nome })
  }

  const podeContaAPagar = podeLancarDespesaEm(base, usuario.id, obraId)
  const precisaEscolher = !despesa && podeContaAPagar && !situacaoEscolhida
  const ehAdmin = podeCorrigirDespesaEm(base, usuario.id, obraId)
  const exigeAnexo = aPagar && !despesa && !ehAdmin
  const engenheirosDaObra = obraId ? base.usuarios.filter((item) => !item.administradorGeral && item.obraIds.includes(obraId)).map((item) => ({ valor: item.id, rotulo: item.nome })) : []
  const diaPago = interpretarData(data)
  const mesDoPagamento = diaPago && diaPago !== 'invalida' ? diaPago.slice(0, 7) : relogio.agora().slice(0, 7)
  const limiteDoMes = obraId ? limiteMensalDoEngenheiro(base, obraId) : 0
  const usadoDoMes = obraId ? usadoNoMes(base, obraId, usuario.id, mesDoPagamento) : 0
  const quantidadeDeParcelas = Number(parcelas) || 1
  const varias = !despesa && aPagar && quantidadeDeParcelas > 1

  const totalDigitado = interpretarNumero(valor)
  const somaDasParcelas = Math.round(linhasDeParcela.reduce((total, linha) => { const n = interpretarNumero(linha.valor); return total + (typeof n === 'number' ? n : 0) }, 0) * 100) / 100
  const totalNumero = typeof totalDigitado === 'number' ? totalDigitado : 0
  const diferenca = Math.round((totalNumero - somaDasParcelas) * 100) / 100
  const conferencia = totalNumero <= 0
    ? { bate: false, texto: 'Informe o valor total acima para conferir a soma das parcelas.' }
    : diferenca === 0
      ? { bate: true, texto: `Soma das parcelas: ${formatarMoeda(somaDasParcelas)}. Confere com o valor total.` }
      : diferenca > 0
        ? { bate: false, texto: `Soma das parcelas: ${formatarMoeda(somaDasParcelas)} de ${formatarMoeda(totalNumero)}. Faltam ${formatarMoeda(diferenca)}.` }
        : { bate: false, texto: `Soma das parcelas: ${formatarMoeda(somaDasParcelas)} de ${formatarMoeda(totalNumero)}. Passou ${formatarMoeda(-diferenca)}.` }

  function mudarParcelas(texto: string) {
    const limpo = texto.replace(/\D/g, '').slice(0, 2)
    setParcelas(limpo)
    const n = Math.min(Number(limpo) || 1, 60)
    setLinhasDeParcela((atual) => Array.from({ length: n }, (_, i) => atual[i] ?? { vencimento: '', valor: '' }))
  }
  function mudarLinha(indice: number, campo: 'vencimento' | 'valor', texto: string) {
    setLinhasDeParcela((atual) => atual.map((linha, i) => (i === indice ? { ...linha, [campo]: texto } : linha)))
  }
  const diaDigitado = interpretarData(aPagar ? vencimento : data)
  const mesDaData = diaDigitado && diaDigitado !== 'invalida' ? diaDigitado.slice(0, 7) : relogio.agora().slice(0, 7)
  const mes = mesEscolhido ?? mesDaData
  const categoriaNome = base.categoriasDespesa.find((item) => item.id === categoriaId)?.nome
  const anterior = !despesa && categoriaId ? ultimaDaCategoria(base, obraId, categoriaId) : null

  function repetirAnterior() {
    if (!anterior) return
    setValor(valorParaCampo(anterior.valor))
    setRecebedor(anterior.recebedor)
    setObservacao(anterior.observacao)
    setDescricao(anterior.detalhe ?? '')
    setEtapaId(anterior.etapaId)
    setMesEscolhido(somarMeses(mesDaDespesa(anterior), 1))
  }

  const resposta = situacaoEscolhida ? (aPagar ? 'a_pagar' : pagoPeloEngenheiro ? 'engenheiro' : 'paga') : ''
  const respostas = [
    ...(ehAdmin ? [{ valor: 'paga', nome: obraId ? 'Já foi paga pela empresa' : 'Já foi paga', explica: 'Entra como paga, na data que você informar.' }] : []),
    { valor: 'a_pagar', nome: 'A pagar', explica: 'Vai para Contas a pagar. Depois de pagar, dê baixa.' },
    ...(obraId ? [{ valor: 'engenheiro', nome: ehAdmin ? 'O engenheiro pagou (reembolsar)' : 'Eu paguei (receber de volta)', explica: 'A empresa fica devendo o valor a quem pagou.' }] : []),
  ]

  async function salvar() {
    const numero = interpretarNumero(valor)
    const dia = interpretarData(data)
    const venc = interpretarData(vencimento)
    const lista = aPagar && varias ? linhasDeParcela.map((linha) => {
      const dia = interpretarData(linha.vencimento)
      const numero = interpretarNumero(linha.valor)
      return { vencimento: dia && dia !== 'invalida' ? dia : '', valor: typeof numero === 'number' ? numero : 0 }
    }) : undefined
    const repetida = categoriaId && !(aPagar && varias) ? despesaDoMesNaCategoria(base, obraId, categoriaId, mes, despesa?.id) : null
    if (repetida && !(await confirmar('Já existe uma despesa neste mês', `Já há "${repetida.descricao}" de ${formatarMoeda(repetida.valor)} com ref. a ${nomeDoMes(mes)} nesta categoria. Lançar mais uma?`, 'Lançar mesmo assim', 'Voltar'))) return
    const resultado = salvarDespesa(base, usuario!.id, obraId, despesa?.id ?? null, {
      categoriaId: categoriaId ?? '', mesReferencia: mes, descricao, valor: typeof numero === 'number' ? numero : 0, data: dia && dia !== 'invalida' ? dia : '',
      aPagar, pagoPorEngenheiro: pagoPeloEngenheiro, ...(pagadorId ? { pagadorId } : {}), vencimento: venc && venc !== 'invalida' ? venc : '', parcelasLista: lista, recebedor, etapaId, atendimentoId, observacao, anexos,
    }, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou && resultado.ok && resultado.id) aoConcluir(resultado.id)
  }

  return (
    <View style={{ gap: 8 }}>
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      {!despesa && podeContaAPagar ? (
        <Quadro titulo="Essa despesa já foi paga?">
          <View style={{ gap: 6 }}>
            {respostas.map((item) => (
              <Pressable key={item.valor} accessibilityRole="radio" accessibilityState={{ selected: resposta === item.valor }} onPress={() => { setAPagar(item.valor === 'a_pagar'); setPagoPeloEngenheiro(item.valor === 'engenheiro'); setSituacaoEscolhida(true) }} style={[estilos.resposta, resposta === item.valor && estilos.respostaMarcada]} testID={`situacao-${item.valor}`}>
                <Text style={[estilos.respostaTexto, resposta === item.valor && { color: tema.branco }]}>{item.nome}</Text>
              </Pressable>
            ))}
          </View>
          {respostas.find((item) => item.valor === resposta) ? <Text style={estilos.detalhe}>{respostas.find((item) => item.valor === resposta)!.explica}</Text> : null}
          {situacaoEscolhida && pagoPeloEngenheiro ? (
            ehAdmin ? <Seletor rotulo="Engenheiro que pagou" valor={pagadorId} opcoes={engenheirosDaObra} onChange={setPagadorId} erro={formulario.erros.pagadorId} mensagemVazia="Nenhum engenheiro está nesta obra." /> : <Text style={estilos.detalhe}>{`Pagamento seu, do seu bolso. Anexe a nota ou o recibo, se houver, e diga quem recebeu. Neste mês: ${formatarMoeda(usadoDoMes)} de ${formatarMoeda(limiteDoMes)} que você pode pagar. O administrador devolve o valor depois.`}</Text>
          ) : null}
        </Quadro>
      ) : despesa && aPagar ? <Text style={estilos.detalhe}>Conta a pagar. A situação muda ao dar baixa.</Text> : null}
      {precisaEscolher ? <Text style={estilos.detalhe}>Responda acima. O resto do formulário aparece em seguida.</Text> : (
      <>
      <Quadro titulo="O que é">
      <Seletor rotulo="Grupo" valor={grupoEscolhido} opcoes={opcoesGrupo} comBusca onChange={(valor) => { setGrupoEscolhido(valor); setCategoriaId(null) }} />
      {grupoEscolhido ? (
        <Seletor rotulo="Categoria" valor={categoriaId} opcoes={opcoesCategoria} comBusca onChange={setCategoriaId} erro={formulario.erros.categoriaId} mensagemVazia="Este grupo não tem categoria disponível." />
      ) : <Text style={formulario.erros.categoriaId ? estilos.erroTexto : estilos.detalhe}>{formulario.erros.categoriaId ?? 'Escolha o grupo para ver as categorias dele.'}</Text>}
      {anterior ? <Botao rotulo={`Repetir a última: ${formatarMoeda(anterior.valor)} · ref. ${nomeDoMes(mesDaDespesa(anterior))}`} variante="secundario" onPress={repetirAnterior} testID="repetir-despesa" /> : null}
      <Campo semRolar rotulo="Detalhe (opcional)" valor={descricao} onChange={setDescricao} erro={formulario.erros.descricao} />
      {categoriaNome ? <Text style={estilos.detalhe}>A despesa fica assim: {tituloDaDespesa(categoriaNome, mes, descricao.trim().replace(/\s+/g, ' '))}</Text> : null}
      <Campo semRolar rotulo={pagoPeloEngenheiro && !despesa ? 'Quem recebeu (obrigatório)' : 'Quem recebeu (opcional)'} valor={recebedor} onChange={setRecebedor} erro={formulario.erros.recebedor} />
      {obraId && atendimentosPosObra.length > 0 ? <Seletor rotulo="Atendimento de pós-obra (opcional)" valor={atendimentoId} opcoes={atendimentosPosObra.map((item) => ({ valor: item.id, rotulo: `${item.local} · ${formatarDataIso(item.data)}` }))} onChange={setAtendimentoId} permitirVazio rotuloVazio="Nenhum" erro={formulario.erros.atendimentoId} /> : null}
      {obraId ? <Seletor rotulo="Etapa (opcional)" valor={etapaId} opcoes={etapas.map((item) => ({ valor: item.id, rotulo: item.nome }))} onChange={setEtapaId} permitirVazio rotuloVazio="Geral da obra" erro={formulario.erros.etapaId} /> : null}
      <Campo semRolar rotulo="Observação (opcional)" valor={observacao} onChange={setObservacao} multilinha />
      </Quadro>
      <Quadro titulo="Valor e data">
      <CampoValor semRolar rotulo={varias ? 'Valor total (R$)' : 'Valor (R$)'} valor={valor} onChange={setValor} erro={formulario.erros.valor} />
      {aPagar && !despesa ? (
        <Campo semRolar rotulo="Número de parcelas (1 = um pagamento só)" valor={parcelas} onChange={mudarParcelas} teclado="number-pad" erro={formulario.erros.parcelas} />
      ) : null}
      {varias ? (
        <>
          {linhasDeParcela.map((linha, i) => (
            <View key={i} style={estilos.parcela}>
              <Text style={estilos.titulo}>Parcela {i + 1} de {linhasDeParcela.length}</Text>
              <View style={estilos.parcelaLinha}>
                <View style={{ flex: 1 }}>
                  <CampoData semRolar rotulo="Vencimento" valor={linha.vencimento} onChange={(texto) => mudarLinha(i, 'vencimento', texto)} erro={formulario.erros[`parcela${i}vencimento`]} dica="" />
                </View>
                <View style={{ flex: 1 }}>
                  <CampoValor semRolar rotulo="Valor (R$)" valor={linha.valor} onChange={(texto) => mudarLinha(i, 'valor', texto)} erro={formulario.erros[`parcela${i}valor`]} />
                </View>
              </View>
            </View>
          ))}
          <Text style={[estilos.soma, conferencia.bate ? estilos.somaOk : estilos.somaErro]}>{conferencia.texto}</Text>
        </>
      ) : aPagar ? (
        <CampoData semRolar rotulo="Data de vencimento" valor={vencimento} onChange={setVencimento} erro={formulario.erros.vencimento} />
      ) : (
        <CampoData semRolar rotulo="Data em que foi paga" valor={data} onChange={setData} erro={formulario.erros.data} />
      )}
      {varias ? <Text style={estilos.detalhe}>O mês de referência de cada parcela é o mês do vencimento dela.</Text> : <View style={{ gap: 6 }}>
        <Text style={estilos.rotuloMes}>Mês de referência</Text>
        <View style={estilos.navegadorMes}>
          <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={() => setMesEscolhido(somarMeses(mes, -1))} hitSlop={8} style={estilos.seta} testID="referencia-anterior"><Text style={estilos.setaTexto}>‹</Text></Pressable>
          <Text style={[estilos.nomeMes, { flex: 1 }]}>{`Ref.: ${nomeDoMes(mes)}`}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={() => setMesEscolhido(somarMeses(mes, 1))} hitSlop={8} style={estilos.seta} testID="referencia-seguinte"><Text style={estilos.setaTexto}>›</Text></Pressable>
        </View>
        <Text style={estilos.detalhe}>O mês a que a despesa se refere, mesmo que o pagamento seja em outro. Sem mexer, acompanha a data.</Text>
        {formulario.erros.mesReferencia ? <Text style={estilos.erroTexto}>{formulario.erros.mesReferencia}</Text> : null}
      </View>}
      </Quadro>
      {!despesa ? (
        <Quadro titulo={exigeAnexo ? 'Conta (obrigatório)' : pagoPeloEngenheiro ? 'Nota ou recibo (opcional)' : 'Notas, boletos e comprovantes'}>
          {formulario.erros.anexos ? <Text style={estilos.erroTexto}>{formulario.erros.anexos}</Text> : null}
          <Text style={estilos.detalhe}>{aPagar ? 'Foto ou PDF do boleto ou da nota. O comprovante do pagamento entra na baixa, feita pelo administrador.' : 'Foto ou PDF. Se o documento ainda não chegou, pode salvar assim e anexar depois: o administrador recebe um alerta até haver um arquivo.'}</Text>
          {anexos.map((anexo, indice) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${indice}`} anexo={anexo} onRemover={() => setAnexos((atual) => atual.filter((_, i) => i !== indice))} />)}
          <EscolherAnexo aoEscolher={(arquivos) => setAnexos((atual) => [...atual, ...arquivos])} desabilitado={formulario.salvando} />
        </Quadro>
      ) : null}
      {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
      <Botao rotulo="Salvar despesa" onPress={() => void salvar()} desabilitado={formulario.salvando} testID="salvar-despesa" />
      </>
      )}
      <Botao rotulo="Cancelar" variante="fantasma" onPress={aoCancelar} />
    </View>
  )
}

/** Lista das despesas da obra, com busca, filtros e total. */
export function DespesasDaObra({ obraId }: { obraId: string | null }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const router = useRouter()
  const [novo, setNovo] = useState(false)
  const [comprovante, setComprovante] = useState<FiltroDeDespesas['comprovante']>('todos')
  const [busca, setBusca] = useState('')
  const [grupoId, setGrupoId] = useState('')
  const [categoriaId, setCategoriaId] = useState('')
  const [etapaId, setEtapaId] = useState('')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [filtrosAbertos, setFiltrosAbertos] = useState(false)
  const [doEngenheiro, setDoEngenheiro] = useState(false)
  const [mes, setMes] = useState('')
  const [limite, setLimite] = useState<string | null>(null)
  const [avisoDoQuadro, setAvisoDoQuadro] = useState<string | null>(null)
  if (!base || !usuario || !perfil) return null
  const obra = obraId ? obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId) : null
  const titulo = obraId ? 'Despesas da obra' : 'Despesas administrativas'
  const raiz = obraId ? `/andamento/${obraId}/despesas` : '/empresa/despesas'
  if (obraId && !obra) return <Tela titulo="Despesas da obra"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  if (!podeVerDespesasEm(base, usuario.id, obraId)) return <SemPermissao />
  const admin = podeCorrigirDespesaEm(base, usuario.id, obraId)
  const hoje = relogio.agora().slice(0, 10)
  const todas = despesasDaObra(base, obraId, true).filter((linha) => !contaAPagar(linha.despesa) || podeVerContaAPagar(base, usuario.id, linha.despesa))
  const visao = obraId ? visaoDasContas(base, obraId) : 'todas'
  const dataDe = interpretarData(de)
  const dataAte = interpretarData(ate)
  const lista = filtrarDespesas(todas, { comprovante, busca, grupoId, categoriaId, etapaId, mes, de: dataDe && dataDe !== 'invalida' ? dataDe : '', ate: dataAte && dataAte !== 'invalida' ? dataAte : '' })
  const etapas = obraId ? base.etapas.filter((item) => item.obraId === obraId).sort((a, b) => a.ordem - b.ordem) : []
  const total = lista.filter((item) => !contaAPagar(item.despesa)).reduce((soma, item) => soma + item.despesa.valor, 0)
  const totalAPagar = lista.filter((item) => contaAPagar(item.despesa)).reduce((soma, item) => soma + item.despesa.valor, 0)
  const abertas = todas.filter((item) => contaAPagar(item.despesa)).length
  const sem = todas.filter((item) => !contaAPagar(item.despesa) && item.despesa.anexos.length === 0).length
  const meses = mesesComDespesa(todas)
  const posicao = meses.indexOf(mes)
  const doMes = mes ? filtrarDespesas(todas, { comprovante: 'todos', busca: '', grupoId: '', categoriaId: '', etapaId: '', mes, de: '', ate: '' }) : todas
  const somar = (itens: typeof todas) => itens.reduce((soma, item) => soma + item.despesa.valor, 0)
  const pagoNoMes = somar(doMes.filter((item) => !contaAPagar(item.despesa)))
  const aPagarNoMes = somar(doMes.filter((item) => contaAPagar(item.despesa)))
  const semNoMes = doMes.filter((item) => !contaAPagar(item.despesa) && item.despesa.anexos.length === 0).length
  const semCifrao = (valor: number) => formatarMoeda(valor).replace(/^R\$\s?/, '')
  const filtrosAtivos = [grupoId, categoriaId, etapaId, mes ? '' : de, mes ? '' : ate].filter(Boolean).length
  // Das setas: com "todos os meses", ‹ vai ao mês mais recente e › ao mais antigo; no resto, anda um mês para trás ou para a frente.
  const irParaOMesAnterior = () => setMes(posicao > 0 ? meses[posicao - 1] : posicao === -1 ? (meses.at(-1) ?? '') : mes)
  const irParaOProximoMes = () => setMes(posicao >= 0 && posicao < meses.length - 1 ? meses[posicao + 1] : posicao === -1 ? (meses[0] ?? '') : mes)
  // Só os grupos de onde se está: da obra, ou da empresa.
  const grupos = gruposOrdenados(base).filter((item) => item.uso === 'ambos' || item.uso === (obraId ? 'obra' : 'empresa'))
  const categoriasDoFiltro = base.categoriasDespesa.filter((item) => (grupoId ? item.grupoId === grupoId : grupos.some((grupo) => grupo.id === item.grupoId))).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  return (
    <Tela
      titulo={novo ? 'Nova despesa' : titulo}
      subtitulo={obra ? semGritar(obra.nome) : 'Empresa'}
      tituloMenor subtituloDiscreto compacto={false} filete
      lateral={obraId ? <MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} onAbrir={(item) => router.push(item.rota)} /> : undefined}
    >
      <RolarParaOTopoQuando quando={novo} />
      <View style={{ gap: 8 }}>
        {!novo ? <AbasDeDespesas ativa="lancamentos" obraId={obraId} /> : null}
        {novo ? (
          <FormularioDespesa base={base} obraId={obraId} aoConcluir={() => setNovo(false)} aoCancelar={() => setNovo(false)} />
        ) : podeLancarDespesaEm(base, usuario.id, obraId) ? <Botao rotulo="Nova despesa" onPress={() => setNovo(true)} testID="nova-despesa" /> : null}
        {!novo ? (
          <View style={estilos.quadroDoMes}>
            <View style={estilos.mesDoQuadro}>
              <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={irParaOMesAnterior} disabled={meses.length === 0 || posicao === 0} hitSlop={8} style={[estilos.seta, (meses.length === 0 || posicao === 0) && estilos.setaOff]} testID="mes-anterior"><Text style={estilos.setaTexto}>‹</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={mes ? 'Ver todos os meses' : 'Todos os meses'} onPress={() => setMes('')} style={{ flex: 1 }}>
                <Text style={estilos.nomeMes}>{mes ? nomeDoMes(mes) : 'Todos os meses'}</Text>
                {mes ? <Text style={estilos.mesDica}>toque para ver todos</Text> : null}
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={irParaOProximoMes} disabled={meses.length === 0 || posicao === meses.length - 1} hitSlop={8} style={[estilos.seta, (meses.length === 0 || posicao === meses.length - 1) && estilos.setaOff]} testID="mes-seguinte"><Text style={estilos.setaTexto}>›</Text></Pressable>
            </View>
            <View style={estilos.linhaDoQuadro}><Text style={estilos.detalhe}>Pago</Text><Text style={estilos.linhaValor}>{semCifrao(pagoNoMes)}</Text></View>
            <View style={estilos.linhaDoQuadro}><Text style={estilos.detalhe}>A pagar</Text><Text style={estilos.linhaValor}>{semCifrao(aPagarNoMes)}</Text></View>
            <View style={estilos.linhaDoQuadro}><Text style={[estilos.detalhe, semNoMes > 0 && { color: tema.perigo }]}>Sem comprovante</Text><Text style={[estilos.linhaValor, semNoMes > 0 && { color: tema.perigo }]}>{semNoMes}</Text></View>
          </View>
        ) : null}
        {!novo && obraId && admin ? (
          <Secao titulo="Engenheiro: o que vê e pode pagar" detalhe={`limite ${formatarMoeda(limiteMensalDoEngenheiro(base, obraId))}`} aberta={doEngenheiro} onAlternar={() => setDoEngenheiro((v) => !v)}>
            <Filtros
              valor={visao}
              onChange={(valor) => { setAvisoDoQuadro(null); void formulario.executar(definirVisaoDasContas(base, usuario.id, obraId, valor as VisaoDasContas), 'ficar') }}
              opcoes={[{ valor: 'todas', nome: 'Todas da obra' }, { valor: 'lancadas', nome: 'Só as que ele lançou' }]}
            />
            <CampoValor semRolar rotulo="Limite mensal que o engenheiro pode pagar do bolso (R$)" valor={limite ?? valorParaCampo(limiteMensalDoEngenheiro(base, obraId))} onChange={setLimite} />
            <Text style={estilos.detalhe}>Zero: o engenheiro não paga nada por conta própria. Vale para cada engenheiro desta obra, por mês, e não conta o que você lança em nome dele.</Text>
            <Text style={estilos.detalhe}>{`Limite que está valendo agora: ${formatarMoeda(limiteMensalDoEngenheiro(base, obraId))} por mês.`}</Text>
            <Botao
              rotulo="Salvar o limite"
              variante="secundario"
              onPress={async () => {
                const n = interpretarNumero(limite ?? valorParaCampo(limiteMensalDoEngenheiro(base, obraId)))
                const resultado = definirLimiteMensal(base, usuario.id, obraId, typeof n === 'number' ? n : 0)
                setAvisoDoQuadro(null)
                const salvou = await formulario.executar(resultado, 'ficar')
                if (salvou && resultado.ok) { setLimite(null); setAvisoDoQuadro(`Limite salvo: ${formatarMoeda(typeof n === 'number' ? n : 0)} por mês.`) }
              }}
              desabilitado={formulario.salvando}
              testID="salvar-limite"
            />
            {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
            {avisoDoQuadro && !formulario.erro ? <Faixa tom="info" texto={avisoDoQuadro} /> : null}
            <Text style={estilos.detalhe}>{visao === 'todas' ? 'O engenheiro vê e recebe alertas de todas as contas a pagar desta obra. Baixa, correção e exclusão continuam só suas.' : 'O engenheiro vê e recebe alertas só das contas que ele mesmo lançou.'}</Text>
          </Secao>
        ) : null}
        {!novo ? (
          <>
        <View style={estilos.abas}>
          {([['todos', 'Todas', todas.length], ...(abertas > 0 ? [['a_pagar', 'A pagar', abertas] as const] : []), ['sem', 'Sem comprovante', sem], ['com', 'Com', todas.length - sem - abertas]] as const).map(([valor, nome, quantidade]) => (
            <Pressable key={valor} accessibilityRole="tab" accessibilityState={{ selected: comprovante === valor }} onPress={() => setComprovante(valor)} style={[estilos.aba, comprovante === valor && estilos.abaMarcada]}>
              <Text style={[estilos.abaTexto, comprovante === valor && estilos.abaTextoMarcado]}>{`${nome} (${quantidade})`}</Text>
            </Pressable>
          ))}
        </View>
        <Campo rotulo="Buscar por descrição, categoria, quem recebeu…" valor={busca} onChange={setBusca} />
        <Pressable accessibilityRole="button" onPress={() => setFiltrosAbertos((atual) => !atual)} hitSlop={8} testID="filtros-despesas">
          <Text style={estilos.link}>{filtrosAbertos ? 'Fechar filtros' : `Filtros${filtrosAtivos ? ` (${filtrosAtivos})` : ''}`}</Text>
        </Pressable>
        {filtrosAbertos ? (
          <View style={estilos.filtros}>
            <Seletor compacto rotulo="Grupo" valor={grupoId || null} opcoes={grupos.map((item) => ({ valor: item.id, rotulo: item.nome }))} comBusca onChange={(valor) => { setGrupoId(valor ?? ''); setCategoriaId('') }} permitirVazio rotuloVazio="Todos os grupos" />
            <Seletor compacto rotulo="Categoria" valor={categoriaId || null} opcoes={categoriasDoFiltro.map((item) => ({ valor: item.id, rotulo: item.nome }))} comBusca onChange={(valor) => setCategoriaId(valor ?? '')} permitirVazio rotuloVazio="Todas as categorias" />
            {obraId ? <Seletor compacto rotulo="Etapa" valor={etapaId || null} opcoes={[{ valor: 'geral', rotulo: 'Geral da obra' }, ...etapas.map((item) => ({ valor: item.id, rotulo: item.nome }))]} onChange={(valor) => setEtapaId(valor ?? '')} permitirVazio rotuloVazio="Todas as etapas" /> : null}
            {mes ? <Text style={estilos.detalhe}>Com um mês escolhido, De e Até não valem. Toque no mês para ver todos.</Text> : null}
            <CampoData rotulo="De" valor={de} onChange={setDe} dica="" />
            <CampoData rotulo="Até" valor={ate} onChange={setAte} dica="" />
          </View>
        ) : null}
        {todas.length === 0 ? <Faixa texto={obraId ? 'Nenhuma despesa lançada nesta obra ainda.' : 'Nenhuma despesa da empresa lançada ainda.'} /> : null}
        {todas.length > 0 && lista.length === 0 ? <Faixa texto="Nenhuma despesa com esses filtros." /> : null}
        {lista.length > 0 ? (
          <View style={estilos.lista}>
            {lista.map((linha, indice) => {
              const despesa = linha.despesa
              const emAberto = contaAPagar(despesa)
              const vencimento = despesa.vencimento ?? despesa.data
              const destaque = emAberto ? destaqueDaConta(diasParaOPrazo(vencimento, hoje)) : null
              const cor = destaque === 'vencida' ? { color: tema.perigo } : null
              const semComprovante = !emAberto && despesa.anexos.length === 0 && !despesa.dispensaComprovanteEm
              const data = formatarDataIso(emAberto ? vencimento : despesa.data)
              const situacao = [
                emAberto ? (destaque === 'vencida' ? 'vencida' : 'a pagar') : '', reembolsoPendente(despesa) ? 'a reembolsar' : '', despesa.posObra ? 'pós-obra' : '',
                despesa.anexos.length > 0 ? `${despesa.anexos.length} 📎` : '',
              ]
              return (
                <Pressable key={despesa.id} accessibilityRole="button" onPress={() => router.push(`${raiz}/${despesa.id}`)} style={[estilos.linha, indice > 0 && estilos.separador, indice % 2 === 1 && estilos.zebra, destaque === 'proxima' && { backgroundColor: tema.contaProximaFundo }]} testID={`despesa-${despesa.id}`}>
                  <Text style={[estilos.linhaData, cor]}>{despesa.data.startsWith(hoje.slice(0, 4)) || emAberto ? data.slice(0, 5) : `${data.slice(0, 6)}${data.slice(8)}`}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[estilos.linhaTitulo, cor]} numberOfLines={1}>{despesa.descricao}</Text>
                    <Text style={[estilos.linhaDetalhe, cor]} numberOfLines={2}>
                      {[linha.categoria, despesa.recebedor, ...situacao].filter(Boolean).join(' · ')}
                      {semComprovante ? <Text style={estilos.semComprovante}> · sem comprovante</Text> : null}
                    </Text>
                  </View>
                  <Text style={[estilos.linhaValor, cor]}>{semCifrao(despesa.valor)}</Text>
                </Pressable>
              )
            })}
            <View style={estilos.rodapeDaLista}>
              <Text style={estilos.rodapeTexto}>{`${lista.length} ${lista.length === 1 ? 'despesa' : 'despesas'}${totalAPagar > 0 ? ` · a pagar ${semCifrao(totalAPagar)}` : ''}`}</Text>
              <Text style={estilos.rodapeTexto}>{semCifrao(total + totalAPagar)}</Text>
            </View>
          </View>
        ) : null}
        {obraId ? <Text style={estilos.detalhe}>Mão de obra por contrato e material por pedido entram sozinhos no resumo.</Text> : null}
          </>
        ) : null}
      </View>
    </Tela>
  )
}

/** Uma despesa: dados, arquivos, e, para o administrador, correção, dispensa do comprovante e exclusão. */
export function DespesaDetalhe({ obraId, despesaId }: { obraId: string | null; despesaId: string }) {
  const formulario = useFormulario()
  const { base, usuario, perfil } = formulario
  const router = useRouter()
  const [editando, setEditando] = useState(false)
  const [baixando, setBaixando] = useState(false)
  const [dataBaixa, setDataBaixa] = useState(formatarDataIso(relogio.agora().slice(0, 10)))
  const [reembolsando, setReembolsando] = useState(false)
  const [dataReembolso, setDataReembolso] = useState(formatarDataIso(relogio.agora().slice(0, 10)))
  const [comprovantesReembolso, setComprovantesReembolso] = useState<ArquivoRevisao[]>([])
  const [valorBaixa, setValorBaixa] = useState('')
  const [comprovantes, setComprovantes] = useState<ArquivoRevisao[]>([])
  if (!base || !usuario || !perfil) return null
  if (!podeVerDespesasEm(base, usuario.id, obraId)) return <SemPermissao />
  const encontrada = base.despesas.find((item) => item.id === despesaId && item.obraId === obraId)
  // Conta a pagar: o administrador vê todas; o engenheiro, as da obra dele conforme a opção da obra.
  const despesa = encontrada && contaAPagar(encontrada) && !podeVerContaAPagar(base, usuario.id, encontrada) ? undefined : encontrada
  const raiz = obraId ? `/andamento/${obraId}/despesas` : '/empresa/despesas'
  const lista = raiz
  if (!despesa) return <Tela titulo="Despesa" tituloMenor subtituloDiscreto compacto={false} filete><Faixa tom="erro" texto="Despesa não encontrada." /></Tela>
  const admin = podeCorrigirDespesaEm(base, usuario.id, obraId)
  const categoria = base.categoriasDespesa.find((item) => item.id === despesa.categoriaId)
  const grupo = base.gruposDespesa.find((item) => item.id === categoria?.grupoId)
  const etapa = base.etapas.find((item) => item.id === despesa.etapaId)
  const aberta = contaAPagar(despesa)
  const diasAteVencer = aberta ? diasParaOPrazo(despesa.vencimento ?? despesa.data, relogio.agora().slice(0, 10)) : 0

  async function anexar(arquivos: ArquivoRevisao[]) {
    await formulario.executar(anexarADespesa(base!, usuario!.id, despesaId, arquivos, relogio), 'ficar')
  }
  async function remover(anexoId: string) {
    const sim = await confirmar('Remover este arquivo?', 'O arquivo deixa de ficar guardado nesta despesa.', 'Remover', 'Cancelar')
    if (sim) await formulario.executar(removerAnexoDaDespesa(base!, usuario!.id, despesaId, anexoId), 'ficar')
  }
  function abrirBaixa() {
    setValorBaixa(valorParaCampo(despesa!.valor))
    setBaixando(true)
  }
  async function confirmarBaixa() {
    const dia = interpretarData(dataBaixa)
    const numero = interpretarNumero(valorBaixa)
    const resultado = darBaixa(base!, usuario!.id, despesaId, { data: dia && dia !== 'invalida' ? dia : '', valor: typeof numero === 'number' ? numero : 0, anexos: comprovantes }, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou) { setBaixando(false); setComprovantes([]) }
  }
  async function confirmarReembolso() {
    const dia = interpretarData(dataReembolso)
    const resultado = reembolsar(base!, usuario!.id, despesaId, { data: dia && dia !== 'invalida' ? dia : '', anexos: comprovantesReembolso }, relogio)
    const salvou = await formulario.executar(resultado, 'ficar')
    if (salvou) { setReembolsando(false); setComprovantesReembolso([]) }
  }
  async function desfazerAPagar() {
    const sim = await confirmar('Desfazer a baixa?', `A conta volta a ficar a pagar, vencendo em ${formatarDataIso(despesa!.vencimento ?? despesa!.data)}${despesa!.valorOriginal ? `, com o valor combinado de ${formatarMoeda(despesa!.valorOriginal)}` : ''}. Os arquivos anexados ficam.`, 'Desfazer a baixa', 'Cancelar')
    if (sim) await formulario.executar(desfazerBaixa(base!, usuario!.id, despesaId), 'ficar')
  }
  async function desfazerODoReembolso() {
    const sim = await confirmar('Desfazer a baixa do reembolso?', `A empresa volta a dever ${formatarMoeda(despesa!.valor)} a ${despesa!.pagoPorEngenheiro?.nome ?? 'o engenheiro'}.`, 'Desfazer a baixa', 'Cancelar')
    if (sim) await formulario.executar(desfazerReembolso(base!, usuario!.id, despesaId), 'ficar')
  }
  async function dispensar(valor: boolean) {
    await formulario.executar(dispensarComprovante(base!, usuario!.id, despesaId, valor, relogio), 'ficar')
  }
  async function excluir() {
    const sim = await confirmar('Excluir esta despesa?', 'A despesa e os arquivos dela saem do aplicativo. Não dá para desfazer.', 'Excluir', 'Cancelar')
    if (sim) await formulario.executar(excluirDespesa(base!, usuario!.id, despesaId), lista)
  }

  const obraDaDespesa = obraId ? base.obras.find((item) => item.id === obraId) : null
  const situacao = aberta
    ? { texto: diasAteVencer < 0 ? 'Vencida' : 'A pagar', tom: diasAteVencer < 0 ? 'ruim' as const : 'atencao' as const }
    : reembolsoPendente(despesa) ? { texto: 'A reembolsar', tom: 'atencao' as const } : { texto: 'Paga', tom: 'bom' as const }

  return (
    <Tela titulo={editando ? 'Corrigir despesa' : 'Despesa'} subtitulo={obraDaDespesa ? semGritar(obraDaDespesa.nome) : 'Empresa'} tituloMenor subtituloDiscreto compacto={false} filete>
      <RolarParaOTopoQuando quando={editando} />
      <View style={{ gap: 8 }}>
        {formulario.erro && !editando ? <Faixa tom="erro" texto={formulario.erro} /> : null}
        {editando ? (
          <FormularioDespesa base={base} obraId={obraId} despesa={despesa} aoConcluir={() => setEditando(false)} aoCancelar={() => setEditando(false)} />
        ) : (
          <Quadro titulo={despesa.descricao} direita={<Etiqueta texto={situacao.texto} tom={situacao.tom} />}>
            <View>
              <Text style={estilos.total}>{formatarMoeda(despesa.valor)}</Text>
              {aberta ? <Text style={[estilos.detalhe, diasAteVencer < 0 && { color: tema.perigo }]}>{`Vence em ${formatarDataIso(despesa.vencimento ?? despesa.data)} · ${textoDoVencimento(diasAteVencer)}`}</Text> : <Text style={estilos.detalhe}>{`Paga em ${formatarDataIso(despesa.data)}`}</Text>}
            </View>
            <View style={{ gap: 2 }}>
              <Text style={estilos.detalhe}>{[grupo?.nome, categoria?.nome].filter(Boolean).join(' · ')}</Text>
              <Text style={estilos.detalhe}>{`Ref.: ${nomeDoMes(mesDaDespesa(despesa))}${despesa.parcelaTotal ? ` · parcela ${despesa.parcelaNumero} de ${despesa.parcelaTotal}` : ''}`}</Text>
              {despesa.valorOriginal ? <Text style={estilos.detalhe}>Valor combinado: {formatarMoeda(despesa.valorOriginal)} · valor pago: {formatarMoeda(despesa.valor)}</Text> : null}
              {despesa.recebedor ? <Text style={estilos.detalhe}>Quem recebeu: {despesa.recebedor}</Text> : null}
              {despesa.pagoPorEngenheiro ? <Text style={estilos.detalhe}>Paga por {despesa.pagoPorEngenheiro.nome}, do bolso. {despesa.reembolso?.situacao === 'reembolsada' ? `Reembolsada em ${formatarDataIso(despesa.reembolso.data ?? '')}${despesa.reembolso.porNome ? ` por ${despesa.reembolso.porNome}` : ''}.` : 'Reembolso pendente.'}</Text> : null}
              {obraId ? <Text style={estilos.detalhe}>Etapa: {etapa?.nome ?? 'Geral da obra'}</Text> : null}
              {despesa.observacao ? <Text style={estilos.detalhe}>{despesa.observacao}</Text> : null}
              <Text style={estilos.detalhe}>Lançada por {despesa.criadoPorNome}{despesa.corrigidoPorNome ? ` · corrigida por ${despesa.corrigidoPorNome}` : ''}</Text>
            </View>
            {admin ? <Botao pequeno rotulo="Corrigir" variante="secundario" onPress={() => setEditando(true)} /> : null}
          </Quadro>
        )}
        {aberta && admin && !editando ? (
          baixando ? (
            <Quadro titulo="Dar baixa">
                <CampoData semRolar rotulo="Data do pagamento" valor={dataBaixa} onChange={setDataBaixa} erro={formulario.erros.data} />
                <CampoValor semRolar rotulo="Valor pago (R$)" valor={valorBaixa} onChange={setValorBaixa} erro={formulario.erros.valor} />
                <Text style={estilos.detalhe}>Se pagou juros, multa ou teve desconto, mude o valor. O valor combinado fica guardado.</Text>
                {comprovantes.map((anexo, indice) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${indice}`} anexo={anexo} onRemover={() => setComprovantes((atual) => atual.filter((_, i) => i !== indice))} />)}
                <EscolherAnexo aoEscolher={(arquivos) => setComprovantes((atual) => [...atual, ...arquivos])} desabilitado={formulario.salvando} />
                <Botao rotulo="Confirmar a baixa" onPress={() => void confirmarBaixa()} desabilitado={formulario.salvando} testID="confirmar-baixa" />
                <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setBaixando(false)} />
            </Quadro>
          ) : <Botao rotulo="Dar baixa (marcar como paga)" onPress={abrirBaixa} testID="dar-baixa" />
        ) : null}
        {reembolsoPendente(despesa) && admin && !editando ? (
          <Quadro titulo="Reembolso">
            <Faixa tom="alerta" texto={`A empresa deve ${formatarMoeda(despesa.valor)} a ${despesa.pagoPorEngenheiro?.nome ?? 'o engenheiro'}.${despesa.anexos.length === 0 ? ' Sem nota nem recibo: confira com quem recebeu antes de reembolsar.' : ''}`} />
            {reembolsando ? (
              <>
                <CampoData semRolar rotulo="Data do reembolso" valor={dataReembolso} onChange={setDataReembolso} erro={formulario.erros.data} />
                {comprovantesReembolso.map((anexo, indice) => <LinhaDeAnexo key={`${anexo.nomeArquivo}-${indice}`} anexo={anexo} onRemover={() => setComprovantesReembolso((atual) => atual.filter((_, i) => i !== indice))} />)}
                <EscolherAnexo aoEscolher={(arquivos) => setComprovantesReembolso((atual) => [...atual, ...arquivos])} desabilitado={formulario.salvando} />
                <Botao rotulo="Confirmar o reembolso" onPress={() => void confirmarReembolso()} desabilitado={formulario.salvando} testID="confirmar-reembolso" />
                <Botao rotulo="Cancelar" variante="fantasma" onPress={() => setReembolsando(false)} />
              </>
            ) : <Botao rotulo="Dar baixa no reembolso" onPress={() => setReembolsando(true)} testID="dar-baixa-reembolso" />}
          </Quadro>
        ) : null}
        {admin && !editando && !aberta && despesa.vencimento ? <Botao rotulo="Desfazer a baixa (voltar a ficar a pagar)" variante="suave" onPress={() => void desfazerAPagar()} desabilitado={formulario.salvando} testID="desfazer-baixa" /> : null}
        {admin && !editando && despesa.reembolso?.situacao === 'reembolsada' ? <Botao rotulo="Desfazer a baixa do reembolso" variante="suave" onPress={() => void desfazerODoReembolso()} desabilitado={formulario.salvando} testID="desfazer-reembolso" /> : null}
        <Quadro titulo="Notas, boletos e comprovantes">
          {despesa.anexos.length === 0 && !aberta ? (
            despesa.dispensaComprovanteEm
              ? <Faixa texto={`Sem comprovante, dispensado por ${despesa.dispensaComprovantePorNome ?? 'o administrador'}.`} />
              : <Faixa tom="alerta" texto="Sem comprovante. O administrador recebe um alerta até haver um arquivo." />
          ) : null}
          {despesa.anexos.map((anexo) => (
            <LinhaDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => router.push(`${raiz}/anexo/${anexo.id}`)} onRemover={admin ? () => void remover(anexo.id) : undefined} />
          ))}
          {podeLancarDespesaEm(base, usuario.id, obraId) || admin ? <EscolherAnexo aoEscolher={(arquivos) => void anexar(arquivos)} desabilitado={formulario.salvando} /> : null}
          {admin && despesa.anexos.length === 0 && !aberta ? (
            <Botao rotulo={despesa.dispensaComprovanteEm ? 'Voltar a exigir o comprovante' : 'Sem comprovante, e está tudo certo'} variante="secundario" onPress={() => void dispensar(!despesa.dispensaComprovanteEm)} desabilitado={formulario.salvando} />
          ) : null}
        </Quadro>
        {admin && !editando ? <Pressable accessibilityRole="button" accessibilityLabel="Excluir despesa" hitSlop={8} onPress={() => void excluir()} disabled={formulario.salvando}><Text style={estilos.excluir}>Excluir despesa</Text></Pressable> : null}
      </View>
    </Tela>
  )
}

export function VerAnexoDaDespesa({ obraId, anexoId }: { obraId: string | null; anexoId: string }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  const registro = base.despesas.find((item) => item.obraId === obraId && item.anexos.some((anexo) => anexo.id === anexoId))
  return <VisorDeAnexo anexo={registro?.anexos.find((item) => item.id === anexoId)} subtitulo={registro?.descricao ?? ''} permitido={podeVerDespesasEm(base, usuario.id, obraId)} />
}

const estilos = StyleSheet.create({
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  total: { ...tipografia.titulo, color: tema.tinta, fontSize: 22 },
  excluir: { ...tipografia.titulo, color: tema.perigo, fontSize: 14, textAlign: 'center', paddingVertical: 10 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  navegadorMes: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, paddingHorizontal: 6, paddingVertical: 4 },
  seta: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  setaOff: { opacity: 0.25 },
  setaTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 26, lineHeight: 28 },
  nomeMes: { ...tipografia.titulo, color: tema.tinta, fontSize: 15, textAlign: 'center' },
  mesDica: { ...tipografia.texto, color: tema.apagado, fontSize: 11, textAlign: 'center' },
  soma: { ...tipografia.titulo, fontSize: 13, lineHeight: 18 },
  somaOk: { color: tema.sucesso },
  somaErro: { color: tema.perigo },
  parcelaLinha: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  parcela: { gap: 6, borderTopWidth: 1, borderTopColor: tema.borda, paddingTop: 8 },
  rotuloMes: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, textDecorationLine: 'underline' },
  filtros: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, padding: 8, gap: 4 },
  resposta: { minHeight: 42, borderWidth: 1, borderColor: tema.tinta, borderRadius: 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 8 },
  respostaMarcada: { backgroundColor: tema.tinta },
  respostaTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, textAlign: 'center' },
  quadroDoMes: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  mesDoQuadro: { flexDirection: 'row', alignItems: 'center', backgroundColor: tema.douradoFundo, paddingHorizontal: 6 },
  linhaDoQuadro: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 4 },
  abas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, borderBottomWidth: 1, borderBottomColor: tema.fio },
  aba: { minHeight: 40, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  abaMarcada: { borderBottomColor: tema.tinta },
  abaTexto: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  abaTextoMarcado: { ...tipografia.titulo, color: tema.tinta },
  zebra: { backgroundColor: tema.papel },
  linhaData: { ...tipografia.texto, color: tema.apagado, fontSize: 11, width: 46 },
  semComprovante: { ...tipografia.titulo, color: tema.perigo, fontSize: 12 },
  rodapeDaLista: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, backgroundColor: tema.tinta, paddingHorizontal: 10, paddingVertical: 7 },
  rodapeTexto: { ...tipografia.titulo, color: tema.branco, fontSize: 13 },
  lista: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 6, minHeight: 44 },
  separador: { borderTopWidth: 1, borderTopColor: tema.borda },
  linhaTitulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  linhaDetalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  linhaValor: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  selo: { ...tipografia.texto, color: tema.perigo, fontSize: 11, borderWidth: 1, borderColor: tema.perigoBorda, backgroundColor: tema.perigoFundo, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  erroTexto: { ...tipografia.texto, color: tema.perigo, fontSize: 13, lineHeight: 18 },
})
