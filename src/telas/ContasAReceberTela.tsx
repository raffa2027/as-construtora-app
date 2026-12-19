import { useRouter } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { formatarDataIso, formatarMoeda } from '@/domain/datas'
import { podeGerirEmpresas } from '@/domain/empresas'
import { relogioReal } from '@/domain/operacoes'
import { contasAReceber, type SituacaoDoRecebimento } from '@/domain/vendas'
import { useFormulario } from '@/telas/usarFormulario'
import { Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { Filtros, Linha, Lista, Etiqueta } from '@/ui/lista'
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
  if (!base || !usuario) return null
  if (!podeGerirEmpresas(base, usuario.id)) return <SemPermissao />
  const hoje = relogio.agora().slice(0, 10)
  const todas = contasAReceber(base, hoje).filter((item) => !obraId || item.obraId === obraId)
  const soma = (situacoes: SituacaoDoRecebimento[]) => todas.filter((item) => situacoes.includes(item.situacao)).reduce((total, item) => total + item.valor, 0)
  const abertas = todas.filter((item) => item.situacao !== 'recebida')
  const atrasadas = todas.filter((item) => item.situacao === 'atrasada')
  const recebidas = todas.filter((item) => item.situacao === 'recebida').sort((a, b) => (b.recebidoEm ?? '').localeCompare(a.recebidoEm ?? ''))
  const daAba = aba === 'abertas' ? abertas : aba === 'atrasadas' ? atrasadas : recebidas
  const ordenadas = [...daAba].sort((a, b) => (a.vencimento ?? '9999').localeCompare(b.vencimento ?? '9999') || a.obra.localeCompare(b.obra))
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
          onChange={(valor) => setAba(valor as Aba)}
          opcoes={[
            { valor: 'abertas', nome: 'A receber', quantidade: abertas.length },
            { valor: 'atrasadas', nome: 'Em atraso', quantidade: atrasadas.length },
            { valor: 'recebidas', nome: 'Recebidas', quantidade: recebidas.length },
          ]}
        />
        {ordenadas.length === 0 ? <Faixa texto={aba === 'recebidas' ? 'Nada recebido ainda.' : aba === 'atrasadas' ? 'Nenhuma parcela em atraso.' : 'Nada a receber no momento.'} /> : (
          <Lista>
            {ordenadas.map((item, indice) => (
              <Linha
                key={item.id}
                primeira={indice === 0}
                titulo={`${item.obra} · ${item.unidade}`}
                detalhe={`${item.descricao}${item.situacao === 'recebida' ? ` · recebido em ${formatarDataIso(item.recebidoEm ?? '')}${item.conta ? ` · ${item.conta}` : ''}` : item.vencimento ? ` · vence em ${formatarDataIso(item.vencimento)}` : ' · sem data combinada'}`}
                direita={<View style={{ alignItems: 'flex-end', gap: 4 }}><Text style={estilos.valorLinha}>{formatarMoeda(item.valor)}</Text>{item.situacao === 'atrasada' ? <Etiqueta texto="Em atraso" tom="ruim" /> : null}</View>}
                onPress={() => router.push(`/andamento/${item.obraId}/vendas/${item.unidadeId}`)}
              />
            ))}
          </Lista>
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
  valorLinha: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
})
