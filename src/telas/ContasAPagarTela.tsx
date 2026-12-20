import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { podeGerirCategorias } from '@/domain/categoriasDespesa'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { contaAPagar, contasAPagar, desfazerBaixa as desfazerBaixaDaConta, destaqueDaConta, nomeDoMes, reembolsosPendentes, textoDoVencimento } from '@/domain/despesas'
import { darBaixaNaParcelaDeEmpreitada, desfazerBaixaDaParcelaDeEmpreitada, diasParaOPrazo, parcelasDeEmpreitadaParaPagar, tituloDoContrato, type SituacaoParcela } from '@/domain/empreitadas'
import { darBaixaNaParcelaDeServico, desfazerBaixaDaParcelaDeServico, nomeDoContratadoServico, parcelasDeServicoParaPagar, ROTULO_FUNCAO, tituloDoContratoServico } from '@/domain/equipeTecnica'
import { relogioReal, type Resultado } from '@/domain/operacoes'
import { parcelasDeCompraParaPagar } from '@/domain/condicoesPagamento'
import { comprasAPagarNaEntrega, darBaixaNaCompra, darBaixaNaParcelaDeCompra, desfazerBaixaDaParcelaDeCompra } from '@/domain/pagamentosCompra'
import { nomeDaPessoa, tituloDoPedido } from '@/domain/pedidos'
import type { Despesa } from '@/domain/tipos'
import { FiltroDePeriodo, limitesDoMes, usePeriodo } from '@/telas/periodo'
import { useFormulario } from '@/telas/usarFormulario'
import { confirmar } from '@/ui/confirmar'
import { Botao, Campo, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { Filtros } from '@/ui/lista'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

/** Uma parcela de contrato (equipe técnica ou empreitada) na lista de Contas a pagar. */
type ParcelaParaPagar = {
  chave: string
  titulo: string
  /** "Fulano · Parcela 2", para a confirmação da baixa. */
  quem: string
  contrato: string
  tipo: string
  obraId: string
  rota: string
  data: string
  valor: number
  falta: number
  situacao: SituacaoParcela
  dias: number
  /** Parcela de material que vence na entrega: sem data. */
  naEntrega?: boolean
  /** Data em que a parcela foi paga (aaaa-mm-dd); vazio se ainda não foi. */
  pagoEm: string
  baixar: () => Resultado
  desfazer: () => Resultado
}
const ultimaData = (datas: string[]) => datas.sort().at(-1) ?? ''
const semAcento = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR')

type Aba = 'abertas' | 'vencidas' | 'pagas' | 'reembolsar'

/** Todas as contas a pagar, das obras e da empresa. Só o administrador. */
export function ContasAPagarTela() {
  const { base, usuario, executar, erro, salvando } = useFormulario()
  const router = useRouter()
  const [aba, setAba] = useState<Aba>('abertas')
  const [busca, setBusca] = useState('')
  const [obraId, setObraId] = useState('')
  const [mes, setMes] = useState('')
  const [visao, setVisao] = useState<'resumo' | 'contas'>('resumo')
  const [obraResumo, setObraResumo] = useState('')
  // Cada aba tem o seu período. As vencidas aparecem sempre, de qualquer data.
  const periodo = usePeriodo(relogio.agora().slice(0, 10), 'ano')
  const periodoResumo = usePeriodo(relogio.agora().slice(0, 10), 'ano')
  const [expandidas, setExpandidas] = useState<string[]>([])
  const alternar = (chave: string) => setExpandidas((lista) => (lista.includes(chave) ? lista.filter((item) => item !== chave) : [...lista, chave]))
  if (!base || !usuario) return null
  if (!podeGerirCategorias(base, usuario.id)) return <SemPermissao />
  const hoje = relogio.agora().slice(0, 10)
  const abertas = contasAPagar(base, usuario.id, hoje)
  const pagas = base.despesas.filter((item) => !contaAPagar(item) && item.vencimento).map((despesa) => ({ despesa, dias: diasParaOPrazo(despesa.vencimento!, hoje) })).sort((a, b) => b.despesa.data.localeCompare(a.despesa.data))
  const vencidas = abertas.filter((item) => item.dias < 0)
  const emSeteDias = abertas.filter((item) => item.dias >= 0 && item.dias <= 7)
  const soma = (itens: { despesa: Despesa }[]) => itens.reduce((total, item) => total + item.despesa.valor, 0)
  const reembolsos = reembolsosPendentes(base, usuario.id).map((despesa) => ({ despesa, dias: 0 }))
  // Parcelas da equipe técnica e das empreitadas, numa lista só.
  const nomeDaObra = (id: string) => base.obras.find((item) => item.id === id)?.nome ?? ''
  const todasAsParcelas: ParcelaParaPagar[] = [
    ...parcelasDeServicoParaPagar(base, usuario.id, hoje).map((item): ParcelaParaPagar => ({
      chave: `servico-${item.contrato.id}-${item.parcela.id}`, titulo: `${nomeDoContratadoServico(base, item.contrato)} · ${ROTULO_FUNCAO[item.contrato.funcao]} · ${item.parcela.rotulo}`,
      quem: `${nomeDoContratadoServico(base, item.contrato)} · ${item.parcela.rotulo}`, contrato: tituloDoContratoServico(item.contrato.numero), tipo: 'equipe técnica',
      obraId: item.contrato.obraId, rota: `/andamento/${item.contrato.obraId}/equipe/${item.contrato.id}`, data: item.parcela.data, valor: item.parcela.valor, falta: item.falta, situacao: item.situacao, dias: item.dias,
      pagoEm: ultimaData(item.contrato.pagamentos.filter((pagamento) => pagamento.parcelaId === item.parcela.id).map((pagamento) => pagamento.data)),
      baixar: () => darBaixaNaParcelaDeServico(base, usuario.id, item.contrato.id, item.parcela.id, hoje, relogio),
      desfazer: () => desfazerBaixaDaParcelaDeServico(base, usuario.id, item.contrato.id, item.parcela.id),
    })),
    ...parcelasDeEmpreitadaParaPagar(base, usuario.id, hoje).map((item): ParcelaParaPagar => {
      const empreiteiro = base.pessoas.find((p) => p.id === item.contrato.empreiteiroId)
      const nome = empreiteiro ? nomeDaPessoa(empreiteiro) : 'Empreiteiro'
      return {
        chave: `empreitada-${item.contrato.id}-${item.parcela.id}`, titulo: `${nome} · ${item.contrato.atividade} · ${item.parcela.rotulo}`, quem: `${nome} · ${item.parcela.rotulo}`,
        contrato: tituloDoContrato(item.contrato.numero), tipo: 'empreitada', obraId: item.contrato.obraId, rota: `/andamento/${item.contrato.obraId}/mao-de-obra/contrato/${item.contrato.id}`,
        data: item.parcela.data, valor: item.parcela.valor, falta: item.falta, situacao: item.situacao, dias: item.dias,
        pagoEm: ultimaData(base.pagamentosEmpreitada.filter((pagamento) => pagamento.contratoId === item.contrato.id && pagamento.parcelaId === item.parcela.id).map((pagamento) => pagamento.data)),
        baixar: () => darBaixaNaParcelaDeEmpreitada(base, usuario.id, item.contrato.id, item.parcela.id, hoje, relogio),
        desfazer: () => desfazerBaixaDaParcelaDeEmpreitada(base, usuario.id, item.contrato.id, item.parcela.id),
      }
    }),
    ...parcelasDeCompraParaPagar(base, usuario.id, hoje).map((item): ParcelaParaPagar => {
      const fornecedor = base.pessoas.find((p) => p.id === item.pedido.fornecedorId)
      const nome = fornecedor ? nomeDaPessoa(fornecedor) : 'Fornecedor'
      return {
        chave: `compra-${item.plano.id}-${item.parcela.id}`, titulo: `${nome} · ${tituloDoPedido(item.plano.numeroPedido)} · ${item.parcela.rotulo}`, quem: `${nome} · ${tituloDoPedido(item.plano.numeroPedido)} · ${item.parcela.rotulo}`,
        contrato: tituloDoPedido(item.plano.numeroPedido), tipo: 'material', obraId: item.plano.obraId, rota: `/andamento/${item.plano.obraId}/compras/${item.pedido.id}`,
        data: item.parcela.data, valor: item.parcela.valor, falta: item.falta, situacao: item.situacao, dias: item.dias, naEntrega: item.parcela.naEntrega,
        // Pagamento sem parcela (anterior ao combinado) quita na ordem: vale a data do último pagamento do pedido.
        pagoEm: ultimaData(base.pagamentosCompra.filter((pagamento) => pagamento.obraId === item.plano.obraId && pagamento.numeroPedido === item.plano.numeroPedido && (pagamento.parcelaId === item.parcela.id || !pagamento.parcelaId)).map((pagamento) => pagamento.data)),
        baixar: () => darBaixaNaParcelaDeCompra(base, usuario.id, item.plano.obraId, item.plano.numeroPedido, item.parcela.id, hoje, relogio),
        desfazer: () => desfazerBaixaDaParcelaDeCompra(base, usuario.id, item.plano.obraId, item.plano.numeroPedido, item.parcela.id),
      }
    }),
  ].sort((a, b) => (a.data || '9999').localeCompare(b.data || '9999'))
  // As vencidas, as dos reembolsos e a lista de vencidas valem de qualquer data; nas abertas o período vale, mais todas as vencidas; nas pagas só o período.
  const valePeriodo = (data: string, vencida: boolean) => (aba === 'vencidas' || aba === 'reembolsar' ? true : aba === 'abertas' ? vencida || periodo.dentro(data) : periodo.dentro(data))
  const parcelasAbertas = todasAsParcelas.filter((item) => item.situacao !== 'paga')
  const parcelasVencidas = parcelasAbertas.filter((item) => item.dias < 0)
  const parcelasPagas = todasAsParcelas.filter((item) => item.situacao === 'paga')
  const parcelasDaAba = aba === 'abertas' ? parcelasAbertas : aba === 'vencidas' ? parcelasVencidas : aba === 'pagas' ? parcelasPagas : []
  const valorDaParcela = (item: ParcelaParaPagar) => (item.situacao === 'paga' ? item.valor : item.falta)
  const somaParcelas = (itens: typeof todasAsParcelas) => itens.reduce((total, item) => total + valorDaParcela(item), 0)
  const parcelasEmSeteDias = parcelasAbertas.filter((item) => item.dias >= 0 && item.dias <= 7)
  if (aba === 'pagas') parcelasDaAba.sort((a, b) => b.pagoEm.localeCompare(a.pagoEm))
  const parcelasFiltradas = parcelasDaAba.filter((item) => {
    if (obraId === 'empresa' ? true : obraId && item.obraId !== obraId) return false
    if (!valePeriodo(aba === 'pagas' ? item.pagoEm : item.data, item.dias < 0)) return false
    if (mes && !(aba === 'pagas' ? item.pagoEm : item.data).startsWith(mes)) return false
    const texto = semAcento([item.titulo, nomeDaObra(item.obraId), item.tipo].join(' '))
    return semAcento(busca).split(/\s+/).filter(Boolean).every((palavra) => texto.includes(palavra))
  })
  // Material já recebido e ainda não pago: sem vencimento, só entra em "A pagar" e não aparece quando um mês está escolhido.
  const comprasTodas = comprasAPagarNaEntrega(base, usuario.id)
  const comprasDaAba = aba === 'abertas' && !mes ? comprasTodas : []
  const nomeDoFornecedor = (item: (typeof comprasTodas)[number]) => {
    const pessoa = base.pessoas.find((p) => p.id === item.pedido.fornecedorId)
    return pessoa ? nomeDaPessoa(pessoa) : 'Fornecedor'
  }
  const comprasFiltradas = comprasDaAba.filter((item) => {
    if (obraId === 'empresa' ? true : obraId && item.pedido.obraId !== obraId) return false
    const texto = semAcento([nomeDoFornecedor(item), tituloDoPedido(item.pedido.numero), nomeDaObra(item.pedido.obraId), 'material pagar na entrega'].join(' '))
    return semAcento(busca).split(/\s+/).filter(Boolean).every((palavra) => texto.includes(palavra))
  })
  const somaCompras = (itens: typeof comprasTodas) => itens.reduce((total, item) => total + item.aPagarNaEntrega, 0)
  const daAba = aba === 'abertas' ? abertas : aba === 'vencidas' ? vencidas : aba === 'reembolsar' ? reembolsos : pagas
  const palavras = semAcento(busca).split(/\s+/).filter(Boolean)
  const nomeDoLugar = (despesa: Despesa) => (despesa.obraId ? base.obras.find((item) => item.id === despesa.obraId)?.nome ?? '' : 'Empresa')
  const filtradas = daAba.filter((item) => {
    if (obraId === 'empresa' ? item.despesa.obraId : obraId && item.despesa.obraId !== obraId) return false
    if (!valePeriodo(aba === 'pagas' ? item.despesa.data : item.despesa.vencimento ?? '', item.dias < 0)) return false
    if (mes && !(aba === 'pagas' ? item.despesa.data : item.despesa.vencimento ?? '').startsWith(mes)) return false
    const texto = semAcento([item.despesa.descricao, item.despesa.recebedor, item.despesa.observacao, nomeDoLugar(item.despesa)].join(' '))
    return palavras.every((palavra) => texto.includes(palavra))
  })
  const dataDaDespesa = (item: (typeof daAba)[number]) => (aba === 'pagas' ? item.despesa.data : item.despesa.vencimento ?? '')
  const dataDaParcela = (item: ParcelaParaPagar) => (aba === 'pagas' ? item.pagoEm : item.data)
  const meses = [...new Set([...daAba.filter((item) => valePeriodo(dataDaDespesa(item), item.dias < 0)).map((item) => dataDaDespesa(item).slice(0, 7)), ...parcelasDaAba.filter((item) => valePeriodo(dataDaParcela(item), item.dias < 0)).map((item) => dataDaParcela(item).slice(0, 7))])].filter(Boolean).sort()
  const rotuloDoMes = aba === 'pagas' ? 'Pagamento' : 'Vencimento'
  const posicao = meses.indexOf(mes)
  const anterior = () => setMes(posicao > 0 ? meses[posicao - 1] : posicao === -1 ? (meses.at(-1) ?? '') : mes)
  const proximo = () => setMes(posicao >= 0 && posicao < meses.length - 1 ? meses[posicao + 1] : posicao === -1 ? (meses[0] ?? '') : mes)
  async function darBaixa(item: ParcelaParaPagar) {
    const sim = await confirmar(`Dar baixa em ${formatarMoeda(item.falta)}?`, `${item.quem}. O pagamento é registrado com a data de hoje. Para anexar o comprovante, abra o contrato.`, 'Dar baixa', 'Cancelar')
    if (sim) await executar(item.baixar(), 'ficar')
  }
  async function desfazerBaixa(item: ParcelaParaPagar) {
    const sim = await confirmar('Desfazer a baixa?', `${item.quem} volta a ficar em aberto, e o pagamento de ${formatarMoeda(item.valor)} registrado nela é apagado. Os comprovantes desse pagamento também saem.`, 'Desfazer a baixa', 'Cancelar')
    if (sim) await executar(item.desfazer(), 'ficar')
  }
  async function desfazerBaixaDaDespesa(despesa: Despesa) {
    const sim = await confirmar('Desfazer a baixa?', `${despesa.descricao} volta a ficar a pagar, vencendo em ${formatarDataIso(despesa.vencimento ?? despesa.data)}${despesa.valorOriginal ? `, com o valor combinado de ${formatarMoeda(despesa.valorOriginal)}` : ''}. Os arquivos anexados ficam.`, 'Desfazer a baixa', 'Cancelar')
    if (sim) await executar(desfazerBaixaDaConta(base!, usuario!.id, despesa.id), 'ficar')
  }
  async function baixaDaCompra(item: (typeof comprasTodas)[number]) {
    const sim = await confirmar(`Dar baixa em ${formatarMoeda(item.aPagarNaEntrega)}?`, `${nomeDoFornecedor(item)} · ${tituloDoPedido(item.pedido.numero)}. O pagamento do que já chegou é registrado com a data de hoje. Para anexar o comprovante, abra o pedido.`, 'Dar baixa', 'Cancelar')
    if (sim) await executar(darBaixaNaCompra(base!, usuario!.id, item.pedido.obraId, item.pedido.numero, hoje, relogio), 'ficar')
  }
  // Resumo: o que vence em cada mês do período escolhido, só do que está em aberto.
  const doResumo = (obraDoItem: string | null) => (obraResumo === '' ? true : obraResumo === 'empresa' ? !obraDoItem : obraDoItem === obraResumo)
  const porMes = new Map<string, number>()
  const somarNoMes = (data: string, valor: number) => { if (data) porMes.set(data.slice(0, 7), (porMes.get(data.slice(0, 7)) ?? 0) + valor) }
  for (const item of abertas) if (doResumo(item.despesa.obraId) && item.despesa.vencimento && periodoResumo.dentro(item.despesa.vencimento)) somarNoMes(item.despesa.vencimento, item.despesa.valor)
  for (const item of parcelasAbertas) if (!item.naEntrega && doResumo(item.obraId) && item.data && periodoResumo.dentro(item.data)) somarNoMes(item.data, item.falta)
  const mesesDoResumo = [...porMes.entries()].sort(([a], [b]) => a.localeCompare(b))
  const totalDoResumo = mesesDoResumo.reduce((total, [, valor]) => total + valor, 0)
  const maiorMes = Math.max(0, ...mesesDoResumo.map(([, valor]) => valor))
  const naEntregaDoResumo = comprasTodas.filter((item) => doResumo(item.pedido.obraId)).reduce((total, item) => total + item.aPagarNaEntrega, 0)
  function abrirMes(mesEscolhido: string) {
    const limites = limitesDoMes(mesEscolhido)
    periodo.definir(limites.de, limites.ate)
    setObraId(obraResumo)
    setAba('abertas')
    setMes('')
    setVisao('contas')
  }
  const rota = (despesa: Despesa) => (despesa.obraId ? `/andamento/${despesa.obraId}/despesas/${despesa.id}` : `/empresa/despesas/${despesa.id}`)

  return (
    <Tela titulo="Contas a pagar" subtitulo="Obras e empresa. Só o administrador vê.">
      <View style={{ gap: 10 }}>
        <Filtros valor={visao} onChange={(valor) => setVisao(valor as 'resumo' | 'contas')} opcoes={[{ valor: 'resumo', nome: 'Resumo' }, { valor: 'contas', nome: 'Contas' }]} />
        {visao === 'resumo' ? (
        <>
        <View style={estilos.resumo}>
          <View style={estilos.resumoItem}><Text style={estilos.resumoRotulo}>Vencidas</Text><Text style={[estilos.resumoValor, vencidas.length > 0 && { color: tema.perigo }]}>{formatarMoeda(soma(vencidas) + somaParcelas(parcelasVencidas))}</Text></View>
          <View style={estilos.resumoItem}><Text style={estilos.resumoRotulo}>Em 7 dias</Text><Text style={estilos.resumoValor}>{formatarMoeda(soma(emSeteDias) + somaParcelas(parcelasEmSeteDias))}</Text></View>
          <View style={estilos.resumoItem}><Text style={estilos.resumoRotulo}>Em aberto</Text><Text style={estilos.resumoValor}>{formatarMoeda(soma(abertas) + somaParcelas(parcelasAbertas) + somaCompras(comprasTodas))}</Text></View>
        </View>
        <Seletor
          compacto rotulo="Obra" valor={obraResumo || null} permitirVazio rotuloVazio="Todas e a empresa" comBusca onChange={(valor) => setObraResumo(valor ?? '')}
          opcoes={[{ valor: 'empresa', rotulo: 'Empresa' }, ...base.obras.map((item) => ({ valor: item.id, rotulo: item.nome }))]}
        />
        <FiltroDePeriodo periodo={periodoResumo} />
        <Text style={estilos.secao}>A pagar por mês de vencimento</Text>
        {mesesDoResumo.length === 0 ? <Faixa texto="Nada a pagar com vencimento neste período." /> : (
          <View style={estilos.lista}>
            {mesesDoResumo.map(([mesDaLinha, valor], indice) => (
              <Pressable key={mesDaLinha} accessibilityRole="button" onPress={() => abrirMes(mesDaLinha)} style={[estilos.linha, estilos.linhaMes, indice > 0 && estilos.separador]}>
                <Text style={estilos.mesNome}>{nomeDoMes(mesDaLinha)}</Text>
                <View style={estilos.mesFaixa}><View style={[estilos.mesBarra, { width: `${maiorMes > 0 ? Math.max(4, (valor / maiorMes) * 100) : 0}%` }]} /></View>
                <Text style={estilos.linhaValor}>{formatarMoeda(valor)}</Text>
              </Pressable>
            ))}
            <View style={[estilos.linha, estilos.linhaMes, estilos.separador]}>
              <Text style={[estilos.linhaTitulo, { flex: 1 }]}>Total do período</Text>
              <Text style={estilos.linhaValor}>{formatarMoeda(totalDoResumo)}</Text>
            </View>
          </View>
        )}
        {naEntregaDoResumo > 0 ? <Text style={estilos.linhaDetalhe}>{`Material já recebido e a pagar na entrega, sem data: ${formatarMoeda(naEntregaDoResumo)}.`}</Text> : null}
        <Text style={estilos.linhaDetalhe}>Toque num mês para ver as contas dele na aba Contas.</Text>
        </>
        ) : null}
        {visao === 'contas' ? (
        <>
        {reembolsos.length > 0 && aba !== 'reembolsar' ? (
          <Pressable accessibilityRole="button" onPress={() => { setAba('reembolsar'); setMes('') }} style={estilos.avisoReembolso} testID="ver-reembolsos">
            <Text style={estilos.avisoReembolsoTexto}>{`${reembolsos.length} ${reembolsos.length === 1 ? 'reembolso' : 'reembolsos'} a fazer a engenheiros · ${formatarMoeda(reembolsos.reduce((total, item) => total + item.despesa.valor, 0))}. Toque para ver.`}</Text>
          </Pressable>
        ) : null}
        <Filtros
          valor={aba}
          onChange={(valor) => { setAba(valor as Aba); setMes('') }}
          opcoes={[
            { valor: 'abertas', nome: 'A pagar', quantidade: abertas.length + parcelasAbertas.length + comprasTodas.length },
            { valor: 'vencidas', nome: 'Vencidas', quantidade: vencidas.length + parcelasVencidas.length },
            { valor: 'pagas', nome: 'Pagas', quantidade: pagas.length + parcelasPagas.length },
            ...(reembolsos.length > 0 || aba === 'reembolsar' ? [{ valor: 'reembolsar', nome: 'A reembolsar', quantidade: reembolsos.length }] : []),
          ]}
        />
        <Campo rotulo="Buscar por descrição, obra, quem recebeu…" valor={busca} onChange={setBusca} />
        <Seletor
          compacto rotulo="Obra" valor={obraId || null} permitirVazio rotuloVazio="Todas e a empresa" comBusca onChange={(valor) => setObraId(valor ?? '')}
          opcoes={[{ valor: 'empresa', rotulo: 'Empresa' }, ...base.obras.map((item) => ({ valor: item.id, rotulo: item.nome }))]}
        />
        {aba === 'vencidas' || aba === 'reembolsar' ? (aba === 'vencidas' ? <Text style={estilos.linhaDetalhe}>As contas vencidas aparecem sempre, de qualquer data.</Text> : null) : <FiltroDePeriodo periodo={periodo} />}
        {meses.length > 0 ? (
          <View style={estilos.navegadorMes}>
            <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={anterior} disabled={posicao === 0} hitSlop={8} style={[estilos.seta, posicao === 0 && estilos.setaOff]}><Text style={estilos.setaTexto}>‹</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Todos os meses" onPress={() => setMes('')} style={{ flex: 1 }}>
              <Text style={estilos.nomeMes}>{mes ? `${rotuloDoMes}: ${nomeDoMes(mes)}` : `${rotuloDoMes}: todos os meses`}</Text>
              {mes ? <Text style={estilos.mesDica}>toque para ver todos</Text> : null}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Próximo mês" onPress={proximo} disabled={posicao === meses.length - 1} hitSlop={8} style={[estilos.seta, posicao === meses.length - 1 && estilos.setaOff]}><Text style={estilos.setaTexto}>›</Text></Pressable>
          </View>
        ) : null}
        <Text style={estilos.total}>{filtradas.length + parcelasFiltradas.length + comprasFiltradas.length} {filtradas.length + parcelasFiltradas.length + comprasFiltradas.length === 1 ? 'conta' : 'contas'} · {formatarMoeda(soma(filtradas) + somaParcelas(parcelasFiltradas) + somaCompras(comprasFiltradas))}</Text>
        {filtradas.length + parcelasFiltradas.length + comprasFiltradas.length > 1 ? (
          <Pressable accessibilityRole="button" onPress={() => {
            const todas = [...comprasFiltradas.map((item) => `c-${item.pedido.id}`), ...parcelasFiltradas.map((item) => `p-${item.chave}`), ...filtradas.map((item) => `d-${item.despesa.id}`)]
            setExpandidas(todas.every((chave) => expandidas.includes(chave)) ? [] : todas)
          }} hitSlop={8}>
            <Text style={estilos.expandirTodas}>{[...comprasFiltradas.map((item) => `c-${item.pedido.id}`), ...parcelasFiltradas.map((item) => `p-${item.chave}`), ...filtradas.map((item) => `d-${item.despesa.id}`)].every((chave) => expandidas.includes(chave)) ? 'Recolher todas' : 'Expandir todas'}</Text>
          </Pressable>
        ) : null}
        {erro ? <Faixa tom="erro" texto={erro} /> : null}
        {daAba.length + parcelasDaAba.length + comprasDaAba.length === 0 ? <Faixa texto={aba === 'pagas' ? 'Nenhuma conta paga ainda.' : aba === 'reembolsar' ? 'Nenhum reembolso pendente.' : aba === 'vencidas' ? 'Nenhuma conta vencida.' : 'Nenhuma conta a pagar. Lance uma em Despesas, escolhendo "A pagar".'} /> : null}
        {daAba.length + parcelasDaAba.length + comprasDaAba.length > 0 && filtradas.length + parcelasFiltradas.length + comprasFiltradas.length === 0 ? <Faixa texto="Nenhuma conta com esses filtros." /> : null}
        {comprasFiltradas.length > 0 ? (
          <View style={estilos.lista}>
            {comprasFiltradas.map((item, indice) => {
              const chave = `c-${item.pedido.id}`
              const aberta = expandidas.includes(chave)
              return (
                <View key={item.pedido.id} style={[estilos.linha, indice > 0 && estilos.separador]}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={() => alternar(chave)} style={estilos.cabecalho}>
                    <Text style={[estilos.linhaTitulo, { flex: 1 }]} numberOfLines={aberta ? 3 : 1}>{`${nomeDoFornecedor(item)} · ${tituloDoPedido(item.pedido.numero)}`}</Text>
                    {aberta ? null : <Text style={estilos.linhaValor}>{formatarMoeda(item.aPagarNaEntrega)}</Text>}
                    <Text style={estilos.setaLinha}>{aberta ? '▴' : '▾'}</Text>
                  </Pressable>
                  {aberta ? (
                    <>
                      <Text style={estilos.linhaDetalhe}>{[nomeDaObra(item.pedido.obraId), 'pagar na entrega', `recebido ${formatarMoeda(item.recebido)}`, item.pago > 0 ? `já pago ${formatarMoeda(item.pago)}` : ''].filter(Boolean).join(' · ')}</Text>
                      <View style={estilos.rodape}>
                        <Text style={estilos.linhaValor}>{formatarMoeda(item.aPagarNaEntrega)}</Text>
                        <View style={{ flex: 1 }} />
                        <Botao pequeno rotulo="Abrir" variante="suave" onPress={() => router.push(`/andamento/${item.pedido.obraId}/compras/${item.pedido.id}`)} />
                        <Botao pequeno rotulo="Dar baixa" variante="secundario" onPress={() => baixaDaCompra(item)} desabilitado={salvando} />
                      </View>
                    </>
                  ) : null}
                </View>
              )
            })}
          </View>
        ) : null}
        {parcelasFiltradas.length > 0 ? (
          <View style={estilos.lista}>
            {parcelasFiltradas.map((item, indice) => {
              const chave = `p-${item.chave}`
              const aberta = expandidas.includes(chave)
              return (
                <View key={item.chave} style={[estilos.linha, indice > 0 && estilos.separador]}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={() => alternar(chave)} style={estilos.cabecalho}>
                    <Text style={[estilos.linhaTitulo, { flex: 1 }]} numberOfLines={aberta ? 3 : 1}>{item.titulo}</Text>
                    {aberta ? null : (
                      <>
                        {item.situacao === 'atrasada' ? <Text style={estilos.selo}>Vencida</Text> : null}
                        <Text style={estilos.linhaValor}>{formatarMoeda(valorDaParcela(item))}</Text>
                      </>
                    )}
                    <Text style={estilos.setaLinha}>{aberta ? '▴' : '▾'}</Text>
                  </Pressable>
                  {aberta ? (
                    <>
                      <Text style={estilos.linhaDetalhe}>
                        {[nomeDaObra(item.obraId), item.contrato, item.naEntrega ? 'na entrega' : `vence ${formatarDataIso(item.data)}`, item.situacao === 'paga' || item.naEntrega ? '' : textoDoVencimento(item.dias), item.situacao === 'parcial' ? 'paga em parte' : '', item.situacao === 'paga' && item.pagoEm ? `pago em ${formatarDataIso(item.pagoEm)}` : ''].filter(Boolean).join(' · ')}
                      </Text>
                      <View style={estilos.rodape}>
                        <Text style={estilos.linhaValor}>{formatarMoeda(valorDaParcela(item))}</Text>
                        {item.situacao === 'atrasada' ? <Text style={estilos.selo}>Vencida</Text> : null}
                        <View style={{ flex: 1 }} />
                        <Botao pequeno rotulo="Abrir" variante="suave" onPress={() => router.push(item.rota)} />
                        {item.situacao !== 'paga' ? <Botao pequeno rotulo="Dar baixa" variante="secundario" onPress={() => darBaixa(item)} desabilitado={salvando} /> : null}
                        {item.situacao === 'paga' ? <Botao pequeno rotulo="Desfazer baixa" variante="suave" onPress={() => void desfazerBaixa(item)} desabilitado={salvando} /> : null}
                      </View>
                    </>
                  ) : null}
                </View>
              )
            })}
          </View>
        ) : null}
        {filtradas.length > 0 ? (
          <View style={estilos.lista}>
            {filtradas.map((item, indice) => {
              const chave = `d-${item.despesa.id}`
              const aberta = expandidas.includes(chave)
              return (
                <View key={item.despesa.id} style={[estilos.linha, indice > 0 && estilos.separador, (aba === 'abertas' || aba === 'vencidas') && destaqueDaConta(item.dias) === 'vencida' && { backgroundColor: tema.contaVencidaFundo }, (aba === 'abertas' || aba === 'vencidas') && destaqueDaConta(item.dias) === 'proxima' && { backgroundColor: tema.contaProximaFundo }]} testID={`conta-${item.despesa.id}`}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={() => alternar(chave)} style={estilos.cabecalho}>
                    <Text style={[estilos.linhaTitulo, { flex: 1 }]} numberOfLines={aberta ? 3 : 1}>{item.despesa.descricao}</Text>
                    {aberta ? null : (
                      <>
                        {(aba === 'abertas' || aba === 'vencidas') && item.dias < 0 ? <Text style={estilos.selo}>Vencida</Text> : null}
                        {aba === 'reembolsar' && item.despesa.anexos.length === 0 ? <Text style={estilos.selo}>Sem comprov.</Text> : null}
                        <Text style={estilos.linhaValor}>{formatarMoeda(item.despesa.valor)}</Text>
                      </>
                    )}
                    <Text style={estilos.setaLinha}>{aberta ? '▴' : '▾'}</Text>
                  </Pressable>
                  {aberta ? (
                    <>
                      <Text style={estilos.linhaDetalhe}>
                        {(aba === 'reembolsar'
                      ? [nomeDoLugar(item.despesa), item.despesa.pagoPorEngenheiro?.nome ?? '', `pago em ${formatarDataIso(item.despesa.data)}`]
                      : [nomeDoLugar(item.despesa), `vence ${formatarDataIso(item.despesa.vencimento ?? item.despesa.data)}`, aba === 'pagas' ? `pago em ${formatarDataIso(item.despesa.data)}` : textoDoVencimento(item.dias)]
                    ).filter(Boolean).join(' · ')}
                      </Text>
                      <View style={estilos.rodape}>
                        <Text style={estilos.linhaValor}>{formatarMoeda(item.despesa.valor)}</Text>
                        {(aba === 'abertas' || aba === 'vencidas') && item.dias < 0 ? <Text style={estilos.selo}>Vencida</Text> : null}
                        {aba === 'reembolsar' && item.despesa.anexos.length === 0 ? <Text style={estilos.selo}>Sem comprov.</Text> : null}
                        <View style={{ flex: 1 }} />
                        <Botao pequeno rotulo={aba === 'pagas' ? 'Abrir' : 'Abrir e dar baixa'} variante="secundario" onPress={() => router.push(rota(item.despesa))} />
                        {aba === 'pagas' && item.despesa.vencimento ? <Botao pequeno rotulo="Desfazer baixa" variante="suave" onPress={() => void desfazerBaixaDaDespesa(item.despesa)} desabilitado={salvando} /> : null}
                      </View>
                    </>
                  ) : null}
                </View>
              )
            })}
          </View>
        ) : null}
        </>
        ) : null}
      </View>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  avisoReembolso: { backgroundColor: tema.contaProximaFundo, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, padding: 10 },
  avisoReembolsoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  resumo: { flexDirection: 'row', gap: 8 },
  resumoItem: { flex: 1, backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, padding: 8, gap: 2 },
  resumoRotulo: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  resumoValor: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  navegadorMes: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, paddingHorizontal: 6, paddingVertical: 4 },
  seta: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  setaOff: { opacity: 0.25 },
  setaTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 26, lineHeight: 28 },
  nomeMes: { ...tipografia.titulo, color: tema.tinta, fontSize: 15, textAlign: 'center' },
  mesDica: { ...tipografia.texto, color: tema.apagado, fontSize: 11, textAlign: 'center' },
  total: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  lista: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, overflow: 'hidden' },
  linha: { gap: 6, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44 },
  expandirTodas: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, textDecorationLine: 'underline' },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  setaLinha: { fontSize: 14, color: tema.tinta },
  rodape: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  separador: { borderTopWidth: 1, borderTopColor: tema.borda },
  linhaTitulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  linhaDetalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  secao: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  linhaMes: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mesNome: { ...tipografia.texto, color: tema.tinta, fontSize: 13, width: 112 },
  mesFaixa: { flex: 1, height: 10, borderRadius: 3, backgroundColor: tema.suave },
  mesBarra: { height: 10, borderRadius: 3, backgroundColor: tema.info },
  linhaValor: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  selo: { ...tipografia.texto, color: tema.perigo, fontSize: 11, borderWidth: 1, borderColor: tema.perigoBorda, backgroundColor: tema.perigoFundo, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
})
