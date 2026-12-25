import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { podeGerirCategorias } from '@/domain/categoriasDespesa'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { contaAPagar, contasAPagar, desfazerBaixa as desfazerBaixaDaConta, destaqueDaConta, nomeDoMes, reembolsosPendentes, textoDoVencimento } from '@/domain/despesas'
import { contasDeContrato, contasNaEntrega, desfazerPagamento, pagamentosRealizados, type ContaDeContrato, type PagamentoRealizado } from '@/domain/baixa'
import { diasParaOPrazo } from '@/domain/empreitadas'
import { semGritar } from '@/domain/nomes'
import { relogioReal } from '@/domain/operacoes'
import type { Despesa } from '@/domain/tipos'
import { FiltroDePeriodo, limitesDoMes, usePeriodo } from '@/telas/periodo'
import { useFormulario } from '@/telas/usarFormulario'
import { confirmar } from '@/ui/confirmar'
import { Botao, Campo, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()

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
  // Parcelas de contratos e pedidos, e as empreitadas sem parcelas, numa lista só.
  const nomeDaObra = (id: string) => semGritar(base.obras.find((item) => item.id === id)?.nome ?? '')
  const todasAsParcelas = contasDeContrato(base, usuario.id, hoje).sort((a, b) => (a.data || '9999').localeCompare(b.data || '9999'))
  // As vencidas, as dos reembolsos e a lista de vencidas valem de qualquer data; nas abertas o período vale, mais todas as vencidas; nas pagas só o período.
  const valePeriodo = (data: string, vencida: boolean) => (aba === 'vencidas' || aba === 'reembolsar' ? true : aba === 'abertas' ? vencida || periodo.dentro(data) : periodo.dentro(data))
  const parcelasAbertas = todasAsParcelas.filter((item) => item.situacao !== 'paga')
  const parcelasVencidas = parcelasAbertas.filter((item) => item.dias < 0)
  const parcelasDaAba = aba === 'abertas' ? parcelasAbertas : aba === 'vencidas' ? parcelasVencidas : []
  // Em "Pagas" entra cada pagamento feito, mesmo o que pagou só parte da conta.
  const pagamentos = pagamentosRealizados(base, usuario.id, hoje)
  const pagamentosDaAba = aba === 'pagas' ? pagamentos : []
  const valorDaParcela = (item: ContaDeContrato) => item.falta
  const somaParcelas = (itens: typeof todasAsParcelas) => itens.reduce((total, item) => total + valorDaParcela(item), 0)
  const parcelasEmSeteDias = parcelasAbertas.filter((item) => item.dias >= 0 && item.dias <= 7)
  const parcelasFiltradas = parcelasDaAba.filter((item) => {
    if (obraId === 'empresa' ? true : obraId && item.obraId !== obraId) return false
    if (!valePeriodo(item.data, item.dias < 0)) return false
    if (mes && !item.data.startsWith(mes)) return false
    const texto = semAcento([item.titulo, item.parcela, item.documento, nomeDaObra(item.obraId), item.tipo].join(' '))
    return semAcento(busca).split(/\s+/).filter(Boolean).every((palavra) => texto.includes(palavra))
  })
  const pagamentosFiltrados = pagamentosDaAba.filter((item) => {
    if (obraId === 'empresa' ? true : obraId && item.obraId !== obraId) return false
    if (!periodo.dentro(item.data) || (mes && !item.data.startsWith(mes))) return false
    const texto = semAcento([item.titulo, item.parcela, item.documento, item.observacao, nomeDaObra(item.obraId), item.tipo].join(' '))
    return semAcento(busca).split(/\s+/).filter(Boolean).every((palavra) => texto.includes(palavra))
  })
  // Material já recebido e ainda não pago: sem vencimento, só entra em "A pagar" e não aparece quando um mês está escolhido.
  const comprasTodas = contasNaEntrega(base, usuario.id)
  const comprasDaAba = aba === 'abertas' && !mes ? comprasTodas : []
  const comprasFiltradas = comprasDaAba.filter((item) => {
    if (obraId === 'empresa' ? true : obraId && item.obraId !== obraId) return false
    const texto = semAcento([item.titulo, nomeDaObra(item.obraId), 'material pagar na entrega'].join(' '))
    return semAcento(busca).split(/\s+/).filter(Boolean).every((palavra) => texto.includes(palavra))
  })
  const somaCompras = (itens: typeof comprasTodas) => itens.reduce((total, item) => total + item.falta, 0)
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
  const dataDaParcela = (item: ContaDeContrato) => item.data
  const meses = [...new Set([...daAba.filter((item) => valePeriodo(dataDaDespesa(item), item.dias < 0)).map((item) => dataDaDespesa(item).slice(0, 7)), ...parcelasDaAba.filter((item) => valePeriodo(dataDaParcela(item), item.dias < 0)).map((item) => dataDaParcela(item).slice(0, 7)), ...pagamentosDaAba.filter((item) => periodo.dentro(item.data)).map((item) => item.data.slice(0, 7))])].filter(Boolean).sort()
  const rotuloDoMes = aba === 'pagas' ? 'Pagamento' : 'Vencimento'
  const posicao = meses.indexOf(mes)
  const anterior = () => setMes(posicao > 0 ? meses[posicao - 1] : posicao === -1 ? (meses.at(-1) ?? '') : mes)
  const proximo = () => setMes(posicao >= 0 && posicao < meses.length - 1 ? meses[posicao + 1] : posicao === -1 ? (meses[0] ?? '') : mes)
  const abrirBaixa = (chave: string) => router.push({ pathname: '/baixa', params: { chave } })
  async function desfazerBaixa(item: PagamentoRealizado) {
    const sim = await confirmar('Desfazer este pagamento?', `${item.titulo} · ${item.parcela}: o pagamento de ${formatarMoeda(item.valor)} de ${formatarDataIso(item.data)} é apagado, com os comprovantes dele, e o valor volta a ficar em aberto.`, 'Desfazer a baixa', 'Cancelar')
    if (sim) await executar(desfazerPagamento(base!, usuario!.id, item.chave), 'ficar')
  }
  async function desfazerBaixaDaDespesa(despesa: Despesa) {
    const sim = await confirmar('Desfazer a baixa?', `${despesa.descricao} volta a ficar a pagar, vencendo em ${formatarDataIso(despesa.vencimento ?? despesa.data)}${despesa.valorOriginal ? `, com o valor combinado de ${formatarMoeda(despesa.valorOriginal)}` : ''}. Os arquivos anexados ficam.`, 'Desfazer a baixa', 'Cancelar')
    if (sim) await executar(desfazerBaixaDaConta(base!, usuario!.id, despesa.id), 'ficar')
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
  const naEntregaDoResumo = comprasTodas.filter((item) => doResumo(item.obraId)).reduce((total, item) => total + item.falta, 0)
  function abrirMes(mesEscolhido: string) {
    const limites = limitesDoMes(mesEscolhido)
    periodo.definir(limites.de, limites.ate)
    setObraId(obraResumo)
    setAba('abertas')
    setMes('')
    setVisao('contas')
  }
  const quantas = filtradas.length + parcelasFiltradas.length + comprasFiltradas.length + pagamentosFiltrados.length
  const rota = (despesa: Despesa) => (despesa.obraId ? `/andamento/${despesa.obraId}/despesas/${despesa.id}` : `/empresa/despesas/${despesa.id}`)

  return (
    <Tela titulo="Contas a pagar" subtitulo="Obras e empresa. Só o administrador vê." tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 10 }}>
        <View style={estilos.seletorVisao}>
          {([['resumo', 'Resumo'], ['contas', 'Contas']] as const).map(([valor, nome]) => (
            <Pressable key={valor} accessibilityRole="tab" accessibilityState={{ selected: visao === valor }} onPress={() => setVisao(valor)} style={[estilos.visao, visao === valor && estilos.visaoMarcada]}>
              <Text style={[estilos.visaoTexto, visao === valor && { color: tema.branco }]}>{nome}</Text>
            </Pressable>
          ))}
        </View>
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
          <View style={estilos.quadroDoResumo}>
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
        <View style={estilos.abas}>
          {([
            ['abertas', 'A pagar', abertas.length + parcelasAbertas.length + comprasTodas.length],
            ['vencidas', 'Vencidas', vencidas.length + parcelasVencidas.length],
            ['pagas', 'Pagas', pagas.length + pagamentos.length],
            ...(reembolsos.length > 0 || aba === 'reembolsar' ? [['reembolsar', 'A reembolsar', reembolsos.length] as const] : []),
          ] as const).map(([valor, nome, quantidade]) => (
            <Pressable key={valor} accessibilityRole="tab" accessibilityState={{ selected: aba === valor }} onPress={() => { setAba(valor as Aba); setMes('') }} style={[estilos.aba, aba === valor && estilos.abaMarcada]}>
              <Text style={[estilos.abaTexto, aba === valor && estilos.abaTextoMarcado]}>{`${nome} (${quantidade})`}</Text>
            </Pressable>
          ))}
        </View>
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
        <Text style={estilos.total}>{quantas} {aba === 'pagas' ? (quantas === 1 ? 'pagamento' : 'pagamentos') : quantas === 1 ? 'conta' : 'contas'} · {formatarMoeda(soma(filtradas) + somaParcelas(parcelasFiltradas) + somaCompras(comprasFiltradas) + pagamentosFiltrados.reduce((total, item) => total + item.valor, 0))}</Text>
        {quantas > 1 ? (
          <Pressable accessibilityRole="button" onPress={() => {
            const todas = [...comprasFiltradas.map((item) => `c-${item.chave}`), ...parcelasFiltradas.map((item) => `p-${item.chave}`), ...pagamentosFiltrados.map((item) => `g-${item.chave}`), ...filtradas.map((item) => `d-${item.despesa.id}`)]
            setExpandidas(todas.every((chave) => expandidas.includes(chave)) ? [] : todas)
          }} hitSlop={8}>
            <Text style={estilos.expandirTodas}>{[...comprasFiltradas.map((item) => `c-${item.chave}`), ...parcelasFiltradas.map((item) => `p-${item.chave}`), ...pagamentosFiltrados.map((item) => `g-${item.chave}`), ...filtradas.map((item) => `d-${item.despesa.id}`)].every((chave) => expandidas.includes(chave)) ? 'Recolher todas' : 'Expandir todas'}</Text>
          </Pressable>
        ) : null}
        {erro ? <Faixa tom="erro" texto={erro} /> : null}
        {daAba.length + parcelasDaAba.length + comprasDaAba.length + pagamentosDaAba.length === 0 ? <Faixa texto={aba === 'pagas' ? 'Nenhuma conta paga ainda.' : aba === 'reembolsar' ? 'Nenhum reembolso pendente.' : aba === 'vencidas' ? 'Nenhuma conta vencida.' : 'Nenhuma conta a pagar. Lance uma em Despesas, escolhendo "A pagar".'} /> : null}
        {daAba.length + parcelasDaAba.length + comprasDaAba.length + pagamentosDaAba.length > 0 && quantas === 0 ? <Faixa texto="Nenhuma conta com esses filtros." /> : null}
        {[...comprasFiltradas, ...parcelasFiltradas].map((item) => {
          const chave = `${item.data ? 'p' : 'c'}-${item.chave}`
          const aberta = expandidas.includes(chave)
          return (
            <View key={item.chave} style={estilos.conta}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={() => alternar(chave)} style={{ gap: 2 }}>
                <View style={estilos.cabecalho}>
                  <Text style={[estilos.linhaTitulo, { flex: 1 }]} numberOfLines={aberta ? 3 : 1}>{item.titulo}</Text>
                  <Text style={estilos.linhaValor}>{formatarMoeda(valorDaParcela(item))}</Text>
                </View>
                <View style={estilos.cabecalho}>
                  <Text style={[estilos.linhaDetalhe, { flex: 1 }]} numberOfLines={aberta ? 3 : 1}>
                    {[nomeDaObra(item.obraId), item.parcela, item.data ? formatarDataIso(item.data) : ''].filter(Boolean).join(' · ')}
                  </Text>
                  {item.pago > 0 ? <Text style={estilos.seloProxima}>Parcial</Text> : null}
                  {item.situacao === 'atrasada' ? <Text style={estilos.selo}>Vencida</Text> : null}
                </View>
                {item.pago > 0 ? <Text style={estilos.parcial}>{`Pago ${formatarMoeda(item.pago)} de ${formatarMoeda(item.valor)} · falta ${formatarMoeda(item.falta)}`}</Text> : null}
              </Pressable>
              {aberta ? (
                <>
                  <Text style={estilos.linhaDetalhe}>
                    {[item.documento, item.tipo, item.data ? textoDoVencimento(item.dias) : ''].filter(Boolean).join(' · ')}
                  </Text>
                  <View style={estilos.botoes}>
                    <View style={{ flex: 1 }}><Botao pequeno rotulo={item.tipo === 'material' ? 'Ver pedido' : 'Ver contrato'} variante="secundario" onPress={() => router.push(item.rota)} /></View>
                    <View style={{ flex: 1 }}>
                      <Botao pequeno rotulo="Dar baixa" onPress={() => abrirBaixa(item.chave)} desabilitado={salvando} />
                    </View>
                  </View>
                </>
              ) : null}
            </View>
          )
        })}
        {pagamentosFiltrados.map((item) => {
          const chave = `g-${item.chave}`
          const aberta = expandidas.includes(chave)
          return (
            <View key={item.chave} style={estilos.conta}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={() => alternar(chave)} style={{ gap: 2 }}>
                <View style={estilos.cabecalho}>
                  <Text style={[estilos.linhaTitulo, { flex: 1 }]} numberOfLines={aberta ? 3 : 1}>{item.titulo}</Text>
                  <Text style={estilos.linhaValor}>{formatarMoeda(item.valor)}</Text>
                </View>
                <Text style={estilos.linhaDetalhe} numberOfLines={aberta ? 3 : 1}>{[nomeDaObra(item.obraId), item.parcela, `pago em ${formatarDataIso(item.data)}`].filter(Boolean).join(' · ')}</Text>
                {item.situacao ? <Text style={estilos.parcial}>{`${item.situacao} · ${formatarMoeda(item.valor)} de ${formatarMoeda(item.total)} · falta ${formatarMoeda(item.falta)}`}</Text> : null}
              </Pressable>
              {aberta ? (
                <>
                  <Text style={estilos.linhaDetalhe}>{[item.documento, item.tipo, item.observacao, item.comprovantes === 0 ? 'sem comprovante' : `${item.comprovantes} ${item.comprovantes === 1 ? 'comprovante' : 'comprovantes'}`].filter(Boolean).join(' · ')}</Text>
                  <View style={estilos.botoes}>
                    <View style={{ flex: 1 }}><Botao pequeno rotulo={item.tipo === 'material' ? 'Ver pedido' : 'Ver contrato'} variante="secundario" onPress={() => router.push(item.rota)} /></View>
                    <View style={{ flex: 1 }}><Botao pequeno rotulo="Desfazer baixa" variante="suave" onPress={() => void desfazerBaixa(item)} desabilitado={salvando} /></View>
                  </View>
                </>
              ) : null}
            </View>
          )
        })}
        {filtradas.length > 0 ? (
          <View style={{ gap: 6 }}>
            {filtradas.map((item) => {
              const chave = `d-${item.despesa.id}`
              const aberta = expandidas.includes(chave)
              return (
                <View key={item.despesa.id} style={estilos.conta} testID={`conta-${item.despesa.id}`}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={() => alternar(chave)} style={estilos.cabecalho}>
                    <Text style={[estilos.linhaTitulo, { flex: 1 }]} numberOfLines={aberta ? 3 : 1}>{item.despesa.descricao}</Text>
                    {aberta ? null : (
                      <>
                        {(aba === 'abertas' || aba === 'vencidas') && item.dias < 0 ? <Text style={estilos.selo}>Vencida</Text> : null}
                        {(aba === 'abertas' || aba === 'vencidas') && destaqueDaConta(item.dias) === 'proxima' ? <Text style={estilos.seloProxima}>A vencer</Text> : null}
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
                        {(aba === 'abertas' || aba === 'vencidas') && destaqueDaConta(item.dias) === 'proxima' ? <Text style={estilos.seloProxima}>A vencer</Text> : null}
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
  avisoReembolso: { backgroundColor: tema.contaProximaFundo, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, padding: 10 },
  avisoReembolsoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  resumo: { flexDirection: 'row', gap: 8 },
  resumoItem: { flex: 1, backgroundColor: tema.branco, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, padding: 8, gap: 2 },
  resumoRotulo: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  resumoValor: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  navegadorMes: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tema.branco, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, paddingHorizontal: 6, paddingVertical: 4 },
  seta: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  setaOff: { opacity: 0.25 },
  setaTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 26, lineHeight: 28 },
  nomeMes: { ...tipografia.titulo, color: tema.tinta, fontSize: 15, textAlign: 'center' },
  mesDica: { ...tipografia.texto, color: tema.apagado, fontSize: 11, textAlign: 'center' },
  total: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  lista: { backgroundColor: tema.branco, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  linha: { gap: 6, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44 },
  quadroDoResumo: { backgroundColor: tema.branco, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  conta: { backgroundColor: tema.branco, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, paddingHorizontal: 12, paddingVertical: 9, gap: 6 },
  botoes: { flexDirection: 'row', gap: 8 },
  seletorVisao: { flexDirection: 'row', borderWidth: 1, borderColor: tema.tinta, borderRadius: 4, overflow: 'hidden', backgroundColor: tema.branco },
  visao: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  visaoMarcada: { backgroundColor: tema.tinta },
  visaoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  abas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, borderBottomWidth: 1, borderBottomColor: tema.fio },
  aba: { minHeight: 40, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  abaMarcada: { borderBottomColor: tema.tinta },
  abaTexto: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  abaTextoMarcado: { ...tipografia.titulo, color: tema.tinta },
  parcial: { ...tipografia.titulo, color: tema.douradoTexto, fontSize: 12 },
  seloProxima: { ...tipografia.texto, color: tema.douradoTexto, fontSize: 11, borderWidth: 1, borderColor: tema.dourado, backgroundColor: tema.douradoFundo, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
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
