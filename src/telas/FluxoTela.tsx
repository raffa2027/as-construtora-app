import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { formatarDataIso, formatarMoeda, interpretarData } from '@/domain/datas'
import { podeGerirEmpresas } from '@/domain/empresas'
import { agruparPorMes, agruparPorObra, contratosNoFluxo, filtrarFluxo, fluxoFinanceiro, periodoDoAtalho, SEM_OBRA, totaisDoFluxo, type GrupoDoFluxo, type ItemDoFluxo, type SituacaoDoFluxo } from '@/domain/fluxo'
import { relogioReal } from '@/domain/operacoes'
import { useBaseDoFinanceiro, useContaDaEmpresa, useNomeDaEmpresaEscolhida } from '@/telas/SeletorDeEmpresa'
import { useFormulario } from '@/telas/usarFormulario'
import { CampoData, Faixa, SemPermissao, Seletor, Tela } from '@/ui/componentes'
import { Etiqueta, Filtros, Lista, type Tom } from '@/ui/lista'
import { Quadro } from '@/ui/quadro'
import { QuadroDeContas } from '@/ui/quadroDeContas'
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
  const daEmpresa = useContaDaEmpresa()
  const daBase = useBaseDoFinanceiro()
  const empresa = useNomeDaEmpresaEscolhida()
  if (!base || !daBase || !usuario) return null
  if (!podeGerirEmpresas(base, usuario.id)) return <SemPermissao />

  const dataDe = interpretarData(de)
  const dataAte = interpretarData(ate)
  const deIso = typeof dataDe === 'string' ? dataDe : ''
  const ateIso = typeof dataAte === 'string' ? dataAte : ''
  const todos = [...fluxoFinanceiro(daBase, hoje), ...contratosNoFluxo(daBase, usuario.id, hoje)].filter((item) => daEmpresa(item.obraId))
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
    <Tela titulo="Fluxo de caixa" subtitulo={[empresa, 'Obras e empresa'].filter(Boolean).join(' · ')} tituloMenor subtituloDiscreto compacto={false} filete>
      <View style={{ gap: 10 }}>
        <Filtros
          valor={atalho}
          onChange={(valor) => escolher(valor as Atalho)}
          opcoes={[
            { valor: 'tudo', nome: 'Tudo' }, { valor: 'mes', nome: 'Este mês' }, { valor: '30dias', nome: 'Próximos 30 dias' }, { valor: 'ano', nome: 'Este ano' },
            ...(atalho === 'outro' ? [{ valor: 'outro', nome: 'Período escolhido' }] : []),
          ]}
        />
        <View style={estilos.linha}>
          <View style={{ flex: 1, flexBasis: 0 }}><CampoData dica="" rotulo="De" valor={de} onChange={(valor) => { setDe(valor); setAtalho('outro') }} /></View>
          <View style={{ flex: 1, flexBasis: 0 }}><CampoData dica="" rotulo="Até" valor={ate} onChange={(valor) => { setAte(valor); setAtalho('outro') }} /></View>
        </View>
        {obrasDoFluxo.length + (temSemObra ? 1 : 0) > 1 ? (
          <Seletor rotulo="Obra" valor={obraId || null} permitirVazio rotuloVazio="Todas as obras" opcoes={[...obrasDoFluxo.map(([valor, rotulo]) => ({ valor, rotulo })), ...(temSemObra ? [{ valor: SEM_OBRA, rotulo: 'Empresa (sem obra)' }] : [])]} onChange={(valor) => setObraId(valor ?? '')} />
        ) : null}

        <View style={[estilos.linha, { alignItems: 'flex-start' }]}>
          {([['pagar', 'A pagar', 'Pagos', '/contas-a-pagar'], ['receber', 'A receber', 'Recebidos', '/contas-a-receber']] as const).map(([lado, titulo, rotuloFeito, rota]) => (
            <QuadroDeContas
              key={lado} titulo={titulo} rotuloFeito={rotuloFeito} feito={totais[lado].quitado}
              vencidos={totais[lado].atrasado} aVencer={totais[lado].aReceber - totais[lado].atrasado} semData={totais[lado].previsto} total={totais[lado].aReceber + totais[lado].previsto}
              onAbrir={() => router.push(rota)} onAbrirFeito={() => router.push(rota)} style={{ flex: 1, flexBasis: 0 }}
            />
          ))}
        </View>
        <Quadro titulo="Saldo (a receber menos a pagar)">
          <Text style={[estilos.valorGrande, { color: corDoSaldo(totais.saldoComPrevisto) }]}>{formatarMoeda(totais.saldoComPrevisto)}</Text>
          {totais.receber.previsto > 0 || totais.pagar.previsto > 0 ? <Text style={estilos.rotulo}>{`Só o que já tem data: ${formatarMoeda(totais.saldoConfirmado)}`}</Text> : null}
        </Quadro>

        <Filtros valor={visao} onChange={(valor) => setVisao(valor as Visao)} opcoes={[{ valor: 'obra', nome: 'Por obra' }, { valor: 'mes', nome: 'Por mês' }]} />
        {grupos.length === 0 ? <Faixa texto="Nada neste período." /> : (
          <View style={{ gap: 8 }}>
            {grupos.map((grupo) => (
              <Grupo key={grupo.chave} grupo={grupo} aberto={abertos.includes(`${visao}-${grupo.chave}`)} onAlternar={() => alternar(`${visao}-${grupo.chave}`)} mostrarObra={visao === 'mes'} onAbrir={(item) => item.obraId && item.unidadeId ? router.push(`/andamento/${item.obraId}/vendas/${item.unidadeId}`) : undefined} />
            ))}
          </View>
        )}
        <Text style={estilos.rotulo}>O que não tem data (valor da Caixa, comissão do corretor e material a pagar na entrega): aparece nos totais e na visão por obra, e não em nenhum mês. A parcela com baixa sem pagamento não entra.</Text>
      </View>
    </Tela>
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

const estilos = estilosDoTema(() => ({
  linha: { flexDirection: 'row', gap: 8 },
  rotulo: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  valorGrande: { ...tipografia.titulo, color: tema.tinta, fontSize: 17 },
  grupo: { backgroundColor: tema.branco, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  grupoCabecalho: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  grupoTitulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  seta: { fontSize: 16, color: tema.tinta },
  item: { paddingHorizontal: 12, paddingVertical: 10, gap: 4 },
  itemTopo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemTitulo: { ...tipografia.texto, color: tema.tinta, fontSize: 14 },
  itemValor: { ...tipografia.titulo, fontSize: 14 },
}))
