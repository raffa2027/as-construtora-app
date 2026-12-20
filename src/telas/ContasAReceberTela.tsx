import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { nomeDoMes } from '@/domain/despesas'
import { podeGerirEmpresas } from '@/domain/empresas'
import { relogioReal } from '@/domain/operacoes'
import { contasAReceber, type SituacaoDoRecebimento } from '@/domain/vendas'
import { FiltroDePeriodo, usePeriodo } from '@/telas/periodo'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { Etiqueta, Filtros } from '@/ui/lista'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()
type Aba = 'abertas' | 'atrasadas' | 'recebidas'

/** O que a empresa tem a receber das vendas: o valor da Caixa e as parcelas do valor extra. Só consulta; o recebimento se registra na própria venda. */
export function ContasAReceberTela() {
  const { base, usuario } = useFormulario()
  const router = useRouter()
  const [aba, setAba] = useState<Aba>('abertas')
  const [obraId, setObraId] = useState('')
  const [expandidas, setExpandidas] = useState<string[]>([])
  const [mes, setMes] = useState('')
  const hoje = relogio.agora().slice(0, 10)
  // Em aberto mostra tudo (a lista encolhe quando se recebe); as recebidas abrem no ano atual, para não acumular.
  const periodo = usePeriodo(hoje, 'tudo')
  if (!base || !usuario) return null
  if (!podeGerirEmpresas(base, usuario.id)) return <SemPermissao />
  const doObra = contasAReceber(base, hoje).filter((item) => !obraId || item.obraId === obraId)
  // O mês de cada conta: o do recebimento, se já recebida; senão o do vencimento. A Caixa sem data combinada só aparece com "todos os meses".
  const dataDaConta = (item: (typeof doObra)[number]) => (item.situacao === 'recebida' ? item.recebidoEm : item.vencimento) ?? ''
  const noPeriodo = doObra.filter((item) => periodo.dentro(dataDaConta(item)))
  const daAbaDoObra = noPeriodo.filter((item) => (aba === 'abertas' ? item.situacao !== 'recebida' : aba === 'atrasadas' ? item.situacao === 'atrasada' : item.situacao === 'recebida'))
  const meses = [...new Set(daAbaDoObra.map((item) => dataDaConta(item).slice(0, 7)))].filter(Boolean).sort()
  const posicao = meses.indexOf(mes)
  const anterior = () => setMes(posicao > 0 ? meses[posicao - 1]! : posicao === -1 ? (meses.at(-1) ?? '') : mes)
  const proximo = () => setMes(posicao >= 0 && posicao < meses.length - 1 ? meses[posicao + 1]! : posicao === -1 ? (meses[0] ?? '') : mes)
  const rotuloDoMes = aba === 'recebidas' ? 'Recebimento' : 'Vencimento'
  const todas = mes ? noPeriodo.filter((item) => dataDaConta(item).slice(0, 7) === mes) : noPeriodo
  const semDataForaDoPeriodo = periodo.limitado ? doObra.filter((item) => item.situacao !== 'recebida' && !item.vencimento).length : 0
  const soma = (situacoes: SituacaoDoRecebimento[]) => todas.filter((item) => situacoes.includes(item.situacao)).reduce((total, item) => total + item.valor, 0)
  const abertas = todas.filter((item) => item.situacao !== 'recebida')
  const atrasadas = todas.filter((item) => item.situacao === 'atrasada')
  const recebidas = todas.filter((item) => item.situacao === 'recebida').sort((a, b) => (b.recebidoEm ?? '').localeCompare(a.recebidoEm ?? ''))
  const daAba = aba === 'abertas' ? abertas : aba === 'atrasadas' ? atrasadas : recebidas
  const ordenadas = [...daAba].sort((a, b) => (a.vencimento ?? '9999').localeCompare(b.vencimento ?? '9999') || a.obra.localeCompare(b.obra))
  const alternar = (id: string) => setExpandidas((lista) => (lista.includes(id) ? lista.filter((chave) => chave !== id) : [...lista, id]))
  const todasAbertas = ordenadas.length > 0 && ordenadas.every((item) => expandidas.includes(item.id))
  const obrasComVenda = base.obras.filter((obra) => base.vendasUnidade.some((venda) => venda.obraId === obra.id))
  return (
    <Tela titulo="Contas a receber" subtitulo="O valor da Caixa e as parcelas do valor extra das vendas.">
      <View style={{ gap: 12 }}>
        <View style={estilos.resumo}>
          <View style={estilos.item}><Text style={estilos.rotulo}>A receber</Text><Text style={estilos.valor}>{formatarMoeda(soma(['a_receber', 'atrasada']))}</Text></View>
          <View style={estilos.item}><Text style={estilos.rotulo}>Em atraso</Text><Text style={[estilos.valor, atrasadas.length > 0 ? { color: tema.perigo } : null]}>{formatarMoeda(soma(['atrasada']))}</Text></View>
          <View style={estilos.item}><Text style={estilos.rotulo}>Recebido</Text><Text style={estilos.valor}>{formatarMoeda(soma(['recebida']))}</Text></View>
        </View>
        {obrasComVenda.length > 1 ? (
          <Seletor rotulo="Obra" valor={obraId || null} permitirVazio rotuloVazio="Todas as obras" opcoes={obrasComVenda.map((obra) => ({ valor: obra.id, rotulo: obra.nome }))} onChange={(valor) => setObraId(valor ?? '')} />
        ) : null}
        <Filtros
          valor={aba}
          onChange={(valor) => { setAba(valor as Aba); setMes(''); periodo.escolher(valor === 'recebidas' ? 'ano' : 'tudo') }}
          opcoes={[
            { valor: 'abertas', nome: 'A receber', quantidade: abertas.length },
            { valor: 'atrasadas', nome: 'Em atraso', quantidade: atrasadas.length },
            { valor: 'recebidas', nome: 'Recebidas', quantidade: recebidas.length },
          ]}
        />
        <FiltroDePeriodo periodo={periodo} />
        {semDataForaDoPeriodo > 0 ? <Text style={estilos.rotulo}>{`${semDataForaDoPeriodo} ${semDataForaDoPeriodo === 1 ? 'valor previsto da Caixa, sem data combinada, não aparece' : 'valores previstos da Caixa, sem data combinada, não aparecem'} num período com datas. Escolha "Tudo" para ver.`}</Text> : null}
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
        {ordenadas.length === 0 ? <Faixa texto={aba === 'recebidas' ? 'Nada recebido ainda.' : aba === 'atrasadas' ? 'Nenhuma parcela em atraso.' : 'Nada a receber no momento.'} /> : (
          <View style={estilos.lista}>
            {ordenadas.map((item, indice) => {
              const aberta = expandidas.includes(item.id)
              const detalhe = `${item.descricao}${item.situacao === 'recebida' ? ` · recebido em ${formatarDataIso(item.recebidoEm ?? '')}${item.conta ? ` · ${item.conta}` : ''}` : item.vencimento ? ` · vence em ${formatarDataIso(item.vencimento)}` : ' · sem data combinada'}`
              return (
                <View key={item.id} style={[estilos.linha, indice > 0 && estilos.separador]}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberta }} onPress={() => alternar(item.id)} style={estilos.cabecalho}>
                    <Text style={[estilos.linhaTitulo, { flex: 1 }]} numberOfLines={aberta ? 3 : 1}>{`${item.obra} · ${item.unidade}`}</Text>
                    {aberta ? null : <Text style={estilos.valorLinha}>{formatarMoeda(item.valor)}</Text>}
                    <Text style={estilos.setaLinha}>{aberta ? '▴' : '▾'}</Text>
                  </Pressable>
                  {aberta ? (
                    <>
                      <Text style={estilos.rotulo}>{detalhe}</Text>
                      <View style={estilos.rodape}>
                        <Text style={estilos.valorLinha}>{formatarMoeda(item.valor)}</Text>
                        {item.situacao === 'atrasada' ? <Etiqueta texto="Em atraso" tom="ruim" /> : null}
                        <View style={{ flex: 1 }} />
                        <Botao pequeno rotulo="Abrir" variante="suave" onPress={() => router.push(`/andamento/${item.obraId}/vendas/${item.unidadeId}`)} />
                      </View>
                    </>
                  ) : item.situacao === 'atrasada' ? <Etiqueta texto="Em atraso" tom="ruim" /> : null}
                </View>
              )
            })}
          </View>
        )}
        <Text style={estilos.rotulo}>Para registrar um recebimento, abra o apartamento: o valor da Caixa na etapa Dinheiro recebido, e as parcelas no cartão Valor extra do cliente.</Text>
      </View>
    </Tela>
  )
}

const estilos = StyleSheet.create({
  resumo: { flexDirection: 'row', gap: 8 },
  item: { flex: 1, flexBasis: 0, backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, padding: 10, gap: 2 },
  rotulo: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  lista: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, overflow: 'hidden' },
  linha: { gap: 6, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44 },
  separador: { borderTopWidth: 1, borderTopColor: tema.borda },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rodape: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  linhaTitulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  setaLinha: { fontSize: 14, color: tema.tinta },
  expandirTodas: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, textDecorationLine: 'underline' },
  navegadorMes: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, paddingHorizontal: 6, paddingVertical: 4 },
  seta: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  setaOff: { opacity: 0.25 },
  setaTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 26, lineHeight: 28 },
  nomeMes: { ...tipografia.titulo, color: tema.tinta, fontSize: 15, textAlign: 'center' },
  mesDica: { ...tipografia.texto, color: tema.apagado, fontSize: 11, textAlign: 'center' },
  valorLinha: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
})
