import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { formatarDataIso, formatarMoeda, interpretarData } from '@/domain/datas'
import { podeGerirEmpresas } from '@/domain/empresas'
import { agruparPorMes, agruparPorObra, filtrarFluxo, fluxoFinanceiro, periodoDoAtalho, SEM_OBRA, totaisDoFluxo, type GrupoDoFluxo, type ItemDoFluxo, type SituacaoDoFluxo } from '@/domain/fluxo'
import { relogioReal } from '@/domain/operacoes'
import { useFormulario } from '@/telas/usarFormulario'
import { CampoData, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { Etiqueta, Filtros, Lista, type Tom } from '@/ui/lista'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

const relogio = relogioReal()
type Atalho = 'mes' | '30dias' | 'ano' | 'tudo' | 'outro'
type Visao = 'obra' | 'mes'

const ETIQUETA: Record<SituacaoDoFluxo, { texto: string; tom: Tom }> = {
  a_vencer: { texto: 'A vencer', tom: 'info' },
  atrasada: { texto: 'Vencida', tom: 'ruim' },
  quitada: { texto: 'Quitada', tom: 'bom' },
  previsto: { texto: 'Previsto', tom: 'atencao' },
}

const corDoSaldo = (valor: number) => (valor < 0 ? tema.perigo : tema.sucesso)

/** O que entra e o que sai da empresa: contas a receber das vendas e contas a pagar, por obra ou por mês, com filtro de datas. */
export function FluxoTela() {
  const { base, usuario } = useFormulario()
  const router = useRouter()
  const hoje = relogio.agora().slice(0, 10)
  const [atalho, setAtalho] = useState<Atalho>('tudo')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [obraId, setObraId] = useState('')
  const [visao, setVisao] = useState<Visao>('obra')
  const [abertos, setAbertos] = useState<string[]>([])
  if (!base || !usuario) return null
  if (!podeGerirEmpresas(base, usuario.id)) return <SemPermissao />

  const dataDe = interpretarData(de)
  const dataAte = interpretarData(ate)
  const deIso = typeof dataDe === 'string' ? dataDe : ''
  const ateIso = typeof dataAte === 'string' ? dataAte : ''
  const todos = fluxoFinanceiro(base, hoje)
  const itens = filtrarFluxo(todos, { obraId, de: deIso, ate: ateIso })
  const totais = totaisDoFluxo(itens)
  const grupos = visao === 'obra' ? agruparPorObra(itens) : agruparPorMes(itens)
  const obrasDoFluxo = [...new Map(todos.filter((item) => item.obraId).map((item) => [item.obraId!, item.obra])).entries()]
  const temSemObra = todos.some((item) => item.obraId === null)

  function escolher(proximo: Atalho) {
    setAtalho(proximo)
    if (proximo === 'outro') return
    const periodo = periodoDoAtalho(proximo, hoje)
    setDe(periodo.de ? formatarDataIso(periodo.de) : '')
    setAte(periodo.ate ? formatarDataIso(periodo.ate) : '')
  }
  const alternar = (chave: string) => setAbertos((lista) => (lista.includes(chave) ? lista.filter((item) => item !== chave) : [...lista, chave]))

  return (
    <Tela titulo="A pagar e a receber" subtitulo="Contas a receber das vendas e contas a pagar, por obra ou por mês.">
      <View style={{ gap: 12 }}>
        <Filtros
          valor={atalho}
          onChange={(valor) => escolher(valor as Atalho)}
          opcoes={[
            { valor: 'tudo', nome: 'Tudo' }, { valor: 'mes', nome: 'Este mês' }, { valor: '30dias', nome: 'Próximos 30 dias' }, { valor: 'ano', nome: 'Este ano' },
            ...(atalho === 'outro' ? [{ valor: 'outro', nome: 'Período escolhido' }] : []),
          ]}
        />
        <View style={estilos.linha}>
          <View style={{ flex: 1, flexBasis: 0 }}><CampoData rotulo="De" valor={de} onChange={(valor) => { setDe(valor); setAtalho('outro') }} /></View>
          <View style={{ flex: 1, flexBasis: 0 }}><CampoData rotulo="Até" valor={ate} onChange={(valor) => { setAte(valor); setAtalho('outro') }} /></View>
        </View>
        {obrasDoFluxo.length + (temSemObra ? 1 : 0) > 1 ? (
          <Seletor rotulo="Obra" valor={obraId || null} permitirVazio rotuloVazio="Todas as obras" opcoes={[...obrasDoFluxo.map(([valor, rotulo]) => ({ valor, rotulo })), ...(temSemObra ? [{ valor: SEM_OBRA, rotulo: 'Empresa (sem obra)' }] : [])]} onChange={(valor) => setObraId(valor ?? '')} />
        ) : null}

        <Text style={estilos.secao}>Total geral</Text>
        <View style={estilos.linha}>
          <Cartao titulo="A receber" valor={totais.receber.aReceber} detalhe={`Vencido ${formatarMoeda(totais.receber.atrasado)} · Recebido ${formatarMoeda(totais.receber.quitado)}`} atraso={totais.receber.atrasado > 0} />
          <Cartao titulo="A pagar" valor={totais.pagar.aReceber} detalhe={`Vencido ${formatarMoeda(totais.pagar.atrasado)} · Pago ${formatarMoeda(totais.pagar.quitado)}`} atraso={totais.pagar.atrasado > 0} />
        </View>
        <View style={estilos.cartaoSaldo}>
          <Text style={estilos.rotulo}>Saldo confirmado (a receber menos a pagar)</Text>
          <Text style={[estilos.valorGrande, { color: corDoSaldo(totais.saldoConfirmado) }]}>{formatarMoeda(totais.saldoConfirmado)}</Text>
          {totais.receber.previsto > 0 || totais.pagar.previsto > 0 ? (
            <Text style={estilos.rotulo}>{`Previsto, sem data: a receber ${formatarMoeda(totais.receber.previsto)} · a pagar ${formatarMoeda(totais.pagar.previsto)}. Saldo contando o previsto: ${formatarMoeda(totais.saldoComPrevisto)}.`}</Text>
          ) : null}
        </View>

        <Filtros valor={visao} onChange={(valor) => setVisao(valor as Visao)} opcoes={[{ valor: 'obra', nome: 'Por obra' }, { valor: 'mes', nome: 'Por mês' }]} />
        {grupos.length === 0 ? <Faixa texto="Nada neste período." /> : (
          <View style={{ gap: 8 }}>
            {grupos.map((grupo) => (
              <Grupo key={grupo.chave} grupo={grupo} aberto={abertos.includes(`${visao}-${grupo.chave}`)} onAlternar={() => alternar(`${visao}-${grupo.chave}`)} mostrarObra={visao === 'mes'} onAbrir={(item) => item.obraId && item.unidadeId ? router.push(`/andamento/${item.obraId}/vendas/${item.unidadeId}`) : undefined} />
            ))}
          </View>
        )}
        <Text style={estilos.rotulo}>O previsto (valor da Caixa e comissão do corretor) não tem data: aparece nos totais e na visão por obra, e não em nenhum mês. A parcela com baixa sem pagamento não entra.</Text>
      </View>
    </Tela>
  )
}

function Cartao({ titulo, valor, detalhe, atraso }: { titulo: string; valor: number; detalhe: string; atraso: boolean }) {
  return (
    <View style={[estilos.cartao, atraso ? { borderColor: tema.perigoBorda } : null]}>
      <Text style={estilos.rotulo}>{titulo}</Text>
      <Text style={estilos.valorGrande}>{formatarMoeda(valor)}</Text>
      <Text style={estilos.rotulo}>{detalhe}</Text>
    </View>
  )
}

function Grupo({ grupo, aberto, onAlternar, mostrarObra, onAbrir }: { grupo: GrupoDoFluxo; aberto: boolean; onAlternar: () => void; mostrarObra: boolean; onAbrir: (item: ItemDoFluxo) => void }) {
  const t = grupo.totais
  const ordenados = [...grupo.itens].sort((a, b) => (a.data ?? '9999').localeCompare(b.data ?? '9999') || a.lado.localeCompare(b.lado))
  const vencido = t.receber.atrasado > 0 || t.pagar.atrasado > 0
  return (
    <View style={[estilos.grupo, vencido ? { borderColor: tema.perigoBorda } : null]}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberto }} onPress={onAlternar} style={estilos.grupoCabecalho}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={estilos.grupoTitulo}>{grupo.titulo}</Text>
          <Text style={estilos.rotulo}>{`Receber ${formatarMoeda(t.receber.aReceber)} · Pagar ${formatarMoeda(t.pagar.aReceber)}`}</Text>
          <Text style={[estilos.rotulo, { color: corDoSaldo(t.saldoConfirmado), fontWeight: '700' }]}>{`Saldo ${formatarMoeda(t.saldoConfirmado)}${t.receber.previsto + t.pagar.previsto > 0 ? ` · previsto ${formatarMoeda(t.receber.previsto - t.pagar.previsto)}` : ''}`}</Text>
        </View>
        <Text style={estilos.seta}>{aberto ? '▴' : '▾'}</Text>
      </Pressable>
      {aberto ? (
        <Lista>
          {ordenados.map((item, indice) => (
            <Pressable key={item.id} disabled={!item.unidadeId} onPress={() => onAbrir(item)} style={[estilos.item, indice > 0 ? { borderTopWidth: 1, borderTopColor: tema.borda } : null]}>
              <View style={estilos.itemTopo}>
                <Text style={[estilos.itemTitulo, { flex: 1 }]}>{item.descricao}</Text>
                <Text style={[estilos.itemValor, { color: item.lado === 'receber' ? tema.sucesso : tema.perigo }]}>{`${item.lado === 'receber' ? '+' : '−'} ${formatarMoeda(item.valor)}`}</Text>
              </View>
              <View style={estilos.itemTopo}>
                <Text style={[estilos.rotulo, { flex: 1 }]}>{`${item.lado === 'receber' ? 'A receber' : 'A pagar'}${mostrarObra ? ` · ${item.obra}` : ''} · ${item.situacao === 'previsto' ? 'data a definir' : `${item.situacao === 'quitada' ? (item.lado === 'receber' ? 'recebido em ' : 'pago em ') : 'vence em '}${formatarDataIso(item.data ?? '')}`}`}</Text>
                <Etiqueta texto={item.situacao === 'quitada' ? (item.lado === 'receber' ? 'Recebida' : 'Paga') : ETIQUETA[item.situacao].texto} tom={ETIQUETA[item.situacao].tom} />
              </View>
            </Pressable>
          ))}
        </Lista>
      ) : null}
    </View>
  )
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', gap: 8 },
  secao: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  rotulo: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  cartao: { flex: 1, flexBasis: 0, backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, padding: 10, gap: 3 },
  cartaoSaldo: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, padding: 12, gap: 3 },
  valorGrande: { ...tipografia.titulo, color: tema.tinta, fontSize: 17 },
  grupo: { backgroundColor: tema.branco, borderRadius: 12, borderWidth: 1, borderColor: tema.borda, overflow: 'hidden' },
  grupoCabecalho: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  grupoTitulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  seta: { fontSize: 16, color: tema.tinta },
  item: { paddingHorizontal: 12, paddingVertical: 10, gap: 4 },
  itemTopo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemTitulo: { ...tipografia.texto, color: tema.tinta, fontSize: 14 },
  itemValor: { ...tipografia.titulo, fontSize: 14 },
})
