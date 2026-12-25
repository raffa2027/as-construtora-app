import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { nomeDoMes } from '@/domain/despesas'
import { podeGerirEmpresas } from '@/domain/empresas'
import { semGritar } from '@/domain/nomes'
import { relogioReal } from '@/domain/operacoes'
import { contasAReceber, receberParcelaDoExtra, type ContaAReceber } from '@/domain/vendas'
import { FiltroDePeriodo, limitesDoMes, usePeriodo } from '@/telas/periodo'
import { useFormulario } from '@/telas/usarFormulario'
import { abrirUnidadeNaVenda } from '@/telas/VendasTelas'
import { confirmar } from '@/ui/confirmar'
import { Botao, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { Etiqueta } from '@/ui/lista'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()
type Aba = 'abertas' | 'atrasadas' | 'recebidas'

/** O que a empresa tem a receber das vendas: o valor da Caixa e as parcelas do valor extra. A parcela do cliente tem baixa aqui; o valor da Caixa conclui a venda e é registrado nela. */
export function ContasAReceberTela() {
  const { base, usuario, executar, erro, salvando } = useFormulario()
  const router = useRouter()
  const [aba, setAba] = useState<Aba>('abertas')
  const [obraId, setObraId] = useState('')
  const [expandidas, setExpandidas] = useState<string[]>([])
  const [mes, setMes] = useState('')
  const hoje = relogio.agora().slice(0, 10)
  const [visao, setVisao] = useState<'resumo' | 'contas'>('resumo')
  const [obraResumo, setObraResumo] = useState('')
  // Cada aba tem o seu período. Em atraso aparece sempre, de qualquer data.
  const periodo = usePeriodo(hoje, 'ano')
  const periodoResumo = usePeriodo(hoje, 'ano')
  if (!base || !usuario) return null
  if (!podeGerirEmpresas(base, usuario.id)) return <SemPermissao />
  const todasContas = contasAReceber(base, hoje)
  const doObra = todasContas.filter((item) => !obraId || item.obraId === obraId)
  // O mês de cada conta: o do recebimento, se já recebida; senão o do vencimento. A Caixa sem data combinada fica só em "A receber", quando nenhum mês está escolhido.
  const dataDaConta = (item: (typeof doObra)[number]) => (item.situacao === 'recebida' ? item.recebidoEm : item.vencimento) ?? ''
  const valePeriodo = (item: (typeof doObra)[number], daAba: Aba) => {
    if (daAba === 'atrasadas') return item.situacao === 'atrasada'
    if (daAba === 'abertas') return item.situacao !== 'recebida' && (item.situacao === 'atrasada' || periodo.dentro(dataDaConta(item)) || !dataDaConta(item))
    return item.situacao === 'recebida' && periodo.dentro(dataDaConta(item))
  }
  const doMes = (itens: typeof doObra) => (mes ? itens.filter((item) => dataDaConta(item).slice(0, 7) === mes) : itens)
  const abertasSemMes = doObra.filter((item) => valePeriodo(item, 'abertas'))
  const atrasadasSemMes = doObra.filter((item) => valePeriodo(item, 'atrasadas'))
  const recebidasSemMes = doObra.filter((item) => valePeriodo(item, 'recebidas'))
  const meses = [...new Set((aba === 'abertas' ? abertasSemMes : aba === 'atrasadas' ? atrasadasSemMes : recebidasSemMes).map((item) => dataDaConta(item).slice(0, 7)))].filter(Boolean).sort()
  const posicao = meses.indexOf(mes)
  const anterior = () => setMes(posicao > 0 ? meses[posicao - 1]! : posicao === -1 ? (meses.at(-1) ?? '') : mes)
  const proximo = () => setMes(posicao >= 0 && posicao < meses.length - 1 ? meses[posicao + 1]! : posicao === -1 ? (meses[0] ?? '') : mes)
  const rotuloDoMes = aba === 'recebidas' ? 'Recebimento' : 'Vencimento'
  // Resumo: os totais de hoje não dependem do período; o por mês e o recebido seguem o período do resumo.
  const doResumo = todasContas.filter((item) => !obraResumo || item.obraId === obraResumo)
  const emAbertoResumo = doResumo.filter((item) => item.situacao !== 'recebida')
  const atrasoResumo = doResumo.filter((item) => item.situacao === 'atrasada')
  const recebidoNoPeriodo = doResumo.filter((item) => item.situacao === 'recebida' && periodoResumo.dentro(item.recebidoEm ?? '')).reduce((total, item) => total + item.valor, 0)
  const porMes = new Map<string, number>()
  for (const item of emAbertoResumo) if (item.vencimento && periodoResumo.dentro(item.vencimento)) porMes.set(item.vencimento.slice(0, 7), (porMes.get(item.vencimento.slice(0, 7)) ?? 0) + item.valor)
  const mesesDoResumo = [...porMes.entries()].sort(([a], [b]) => a.localeCompare(b))
  const totalDoResumo = mesesDoResumo.reduce((total, [, valor]) => total + valor, 0)
  const maiorMes = Math.max(0, ...mesesDoResumo.map(([, valor]) => valor))
  const caixaSemData = emAbertoResumo.filter((item) => !item.vencimento).reduce((total, item) => total + item.valor, 0)
  const somar = (itens: typeof doResumo) => itens.reduce((total, item) => total + item.valor, 0)
  function abrirMes(mesEscolhido: string) {
    const limites = limitesDoMes(mesEscolhido)
    periodo.definir(limites.de, limites.ate)
    setObraId(obraResumo)
    setAba('abertas')
    setMes('')
    setVisao('contas')
  }
  const abertas = doMes(abertasSemMes)
  const atrasadas = doMes(atrasadasSemMes)
  const recebidas = doMes(recebidasSemMes).sort((a, b) => (b.recebidoEm ?? '').localeCompare(a.recebidoEm ?? ''))
  const daAba = aba === 'abertas' ? abertas : aba === 'atrasadas' ? atrasadas : recebidas
  const ordenadas = [...daAba].sort((a, b) => (a.vencimento ?? '9999').localeCompare(b.vencimento ?? '9999') || a.obra.localeCompare(b.obra))
  const alternar = (id: string) => setExpandidas((lista) => (lista.includes(id) ? lista.filter((chave) => chave !== id) : [...lista, id]))
  const todasAbertas = ordenadas.length > 0 && ordenadas.every((item) => expandidas.includes(item.id))
  const admin = usuario.administradorGeral
  function abrirVenda(item: ContaAReceber) {
    abrirUnidadeNaVenda()
    router.push(`/andamento/${item.obraId}/vendas/${item.unidadeId}`)
  }
  async function desfazer(item: ContaAReceber) {
    const sim = await confirmar('Desfazer a baixa?', `${item.unidade} · ${item.descricao}: a parcela volta a ficar em aberto.`, 'Desfazer a baixa', 'Cancelar')
    if (sim) await executar(receberParcelaDoExtra(base!, usuario!.id, item.vendaId, item.id.slice(item.vendaId.length + 1), null), 'ficar')
  }
  const obrasComVenda = base.obras.filter((obra) => base.vendasUnidade.some((venda) => venda.obraId === obra.id))
  return (
    <Tela titulo="Contas a receber" subtitulo="O valor da Caixa e as parcelas do valor extra das vendas." tituloMenor subtituloDiscreto compacto={false} filete>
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
          <View style={estilos.item}><Text style={estilos.rotulo}>A receber</Text><Text style={estilos.valor}>{formatarMoeda(somar(emAbertoResumo))}</Text></View>
          <View style={estilos.item}><Text style={estilos.rotulo}>Em atraso</Text><Text style={[estilos.valor, atrasoResumo.length > 0 ? { color: tema.perigo } : null]}>{formatarMoeda(somar(atrasoResumo))}</Text></View>
          <View style={estilos.item}><Text style={estilos.rotulo}>Recebido no período</Text><Text style={estilos.valor}>{formatarMoeda(recebidoNoPeriodo)}</Text></View>
        </View>
        {obrasComVenda.length > 1 ? (
          <Seletor rotulo="Obra" valor={obraResumo || null} permitirVazio rotuloVazio="Todas as obras" opcoes={obrasComVenda.map((obra) => ({ valor: obra.id, rotulo: obra.nome }))} onChange={(valor) => setObraResumo(valor ?? '')} />
        ) : null}
        <FiltroDePeriodo periodo={periodoResumo} />
        <Text style={estilos.secao}>A receber por mês de vencimento</Text>
        {mesesDoResumo.length === 0 ? <Faixa texto="Nada a receber com vencimento neste período." /> : (
          <View style={estilos.lista}>
            {mesesDoResumo.map(([mesDaLinha, valor], indice) => (
              <Pressable key={mesDaLinha} accessibilityRole="button" onPress={() => abrirMes(mesDaLinha)} style={[estilos.linha, estilos.linhaMes, indice > 0 && estilos.separador]}>
                <Text style={estilos.mesNome}>{nomeDoMes(mesDaLinha)}</Text>
                <View style={estilos.mesFaixa}><View style={[estilos.mesBarra, { width: `${maiorMes > 0 ? Math.max(4, (valor / maiorMes) * 100) : 0}%` }]} /></View>
                <Text style={estilos.valorLinha}>{formatarMoeda(valor)}</Text>
              </Pressable>
            ))}
            <View style={[estilos.linha, estilos.linhaMes, estilos.separador]}>
              <Text style={[estilos.linhaTitulo, { flex: 1 }]}>Total do período</Text>
              <Text style={estilos.valorLinha}>{formatarMoeda(totalDoResumo)}</Text>
            </View>
          </View>
        )}
        {caixaSemData > 0 ? <Text style={estilos.rotulo}>{`Valor da Caixa previsto, sem data combinada: ${formatarMoeda(caixaSemData)}.`}</Text> : null}
        <Text style={estilos.rotulo}>Toque num mês para ver as contas dele na aba Contas.</Text>
        </>
        ) : null}
        {visao === 'contas' ? (
        <>
        {obrasComVenda.length > 1 ? (
          <Seletor rotulo="Obra" valor={obraId || null} permitirVazio rotuloVazio="Todas as obras" opcoes={obrasComVenda.map((obra) => ({ valor: obra.id, rotulo: obra.nome }))} onChange={(valor) => setObraId(valor ?? '')} />
        ) : null}
        <View style={estilos.abas}>
          {([['abertas', 'A receber', abertas.length], ['atrasadas', 'Em atraso', atrasadas.length], ['recebidas', 'Recebidas', recebidas.length]] as const).map(([valor, nome, quantidade]) => (
            <Pressable key={valor} accessibilityRole="tab" accessibilityState={{ selected: aba === valor }} onPress={() => { setAba(valor); setMes('') }} style={[estilos.aba, aba === valor && estilos.abaMarcada]}>
              <Text style={[estilos.abaTexto, aba === valor && estilos.abaTextoMarcado]}>{`${nome} (${quantidade})`}</Text>
            </Pressable>
          ))}
        </View>
        {aba === 'atrasadas' ? <Text style={estilos.rotulo}>O que está em atraso aparece sempre, de qualquer data.</Text> : <FiltroDePeriodo periodo={periodo} />}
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
        {ordenadas.length > 1 ? (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setExpandidas(todasAbertas ? [] : ordenadas.map((item) => item.id))}>
            <Text style={estilos.expandirTodas}>{todasAbertas ? 'Recolher todas' : 'Expandir todas'}</Text>
          </Pressable>
        ) : null}
        {erro ? <Faixa tom="erro" texto={erro} /> : null}
        {ordenadas.length === 0 ? <Faixa texto={aba === 'recebidas' ? 'Nada recebido ainda.' : aba === 'atrasadas' ? 'Nenhuma parcela em atraso.' : 'Nada a receber no momento.'} /> : (
          <View style={{ gap: 6 }}>
            {ordenadas.map((item) => {
              const aberta = expandidas.includes(item.id)
              const recebida = item.situacao === 'recebida'
              const quando = recebida ? `recebido em ${formatarDataIso(item.recebidoEm ?? '')}` : item.vencimento ? formatarDataIso(item.vencimento) : 'sem data combinada'
              return (
                <View key={item.id} style={estilos.conta}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={() => alternar(item.id)} style={{ gap: 2 }}>
                    <View style={estilos.cabecalho}>
                      <Text style={[estilos.linhaTitulo, { flex: 1 }]} numberOfLines={aberta ? 3 : 1}>{`${semGritar(item.obra)} · ${item.unidade}`}</Text>
                      <Text style={estilos.valorLinha}>{formatarMoeda(item.valor)}</Text>
                    </View>
                    <View style={estilos.cabecalho}>
                      <Text style={[estilos.rotulo, { flex: 1 }]} numberOfLines={aberta ? 3 : 1}>{`${item.descricao} · ${quando}`}</Text>
                      {item.situacao === 'atrasada' ? <Etiqueta texto="Em atraso" tom="ruim" /> : null}
                    </View>
                  </Pressable>
                  {aberta ? (
                    <>
                      {item.conta ? <Text style={estilos.rotulo}>{item.conta}</Text> : null}
                      <View style={estilos.botoes}>
                        {item.tipo === 'caixa' && !recebida ? (
                          <View style={{ flex: 1 }}><Botao pequeno rotulo="Abrir a venda e receber" onPress={() => abrirVenda(item)} /></View>
                        ) : (
                          <View style={{ flex: 1 }}><Botao pequeno rotulo="Abrir venda" variante="secundario" onPress={() => abrirVenda(item)} /></View>
                        )}
                        {item.tipo === 'parcela' && admin ? (
                          <View style={{ flex: 1 }}>
                            {recebida
                              ? <Botao pequeno rotulo="Desfazer baixa" variante="suave" onPress={() => void desfazer(item)} desabilitado={salvando} />
                              : <Botao pequeno rotulo="Dar baixa" onPress={() => router.push({ pathname: '/receber', params: { id: item.id } })} />}
                          </View>
                        ) : null}
                      </View>
                    </>
                  ) : null}
                </View>
              )
            })}
          </View>
        )}
        </>
        ) : null}
        <Text style={estilos.rotulo}>As parcelas do cliente têm baixa aqui. O valor da Caixa é recebido na venda, na etapa Dinheiro recebido.</Text>
      </View>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  resumo: { flexDirection: 'row', gap: 8 },
  item: { flex: 1, flexBasis: 0, backgroundColor: tema.branco, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, padding: 10, gap: 2 },
  rotulo: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  lista: { backgroundColor: tema.branco, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  linha: { gap: 6, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44 },
  separador: { borderTopWidth: 1, borderTopColor: tema.borda },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: 8 },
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
  linhaTitulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  expandirTodas: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, textDecorationLine: 'underline' },
  navegadorMes: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tema.branco, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, paddingHorizontal: 6, paddingVertical: 4 },
  seta: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  setaOff: { opacity: 0.25 },
  setaTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 26, lineHeight: 28 },
  nomeMes: { ...tipografia.titulo, color: tema.tinta, fontSize: 15, textAlign: 'center' },
  mesDica: { ...tipografia.texto, color: tema.apagado, fontSize: 11, textAlign: 'center' },
  secao: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  linhaMes: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mesNome: { ...tipografia.texto, color: tema.tinta, fontSize: 13, width: 112 },
  mesFaixa: { flex: 1, height: 10, borderRadius: 3, backgroundColor: tema.suave },
  mesBarra: { height: 10, borderRadius: 3, backgroundColor: tema.info },
  valorLinha: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
})
