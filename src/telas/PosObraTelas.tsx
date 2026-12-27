import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { escolherFotos } from '@/dados/fotos'
import { fotosParaPdf } from '@/dados/fotosParaPdf'
import type { OrigemDaFoto } from '@/dados/fotosComum'
import { formatarDataIso, formatarMoeda, interpretarData } from '@/domain/datas'
import { relogioReal } from '@/domain/operacoes'
import { atendimentoEmHtml } from '@/domain/relatorioDiario'
import { entregarPdf } from '@/ui/pdf'
import { semGritar } from '@/domain/nomes'
import { apartamentosVendidos, fimDaGarantia, garantiaVencida } from '@/domain/garantia'
import { textoDaGarantia } from '@/telas/Garantia'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { atendimentosDaObra, custoDoAtendimento, ROTULO_SITUACAO_ATENDIMENTO, salvarAtendimento, SITUACOES_DO_ATENDIMENTO } from '@/domain/posObra'
import { obraConcluida, type FotoDiario, type SituacaoDoAtendimento } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { FotoDoDiario, VisualizadorDeFotos } from '@/telas/DiarioTelas'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, Faixa, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { Etiqueta } from '@/ui/lista'
import { Quadro } from '@/ui/quadro'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

const TOM: Record<SituacaoDoAtendimento, 'ruim' | 'atencao' | 'bom'> = { aberto: 'ruim', em_andamento: 'atencao', resolvido: 'bom' }

function useContexto(obraId: string) {
  const { base, usuario, perfil } = useSessao()
  if (!base || !usuario || !perfil) return null
  const permite = (acao: 'ver' | 'lancar') => pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'diario', acao)
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  return { base, usuario, obra, ver: permite('ver'), lancar: permite('lancar') }
}

/** Opções numa faixa só: o filtro da lista e a situação do atendimento. */
function Faixinha<T extends string>({ opcoes, valor, onEscolher, desabilitada }: { opcoes: { valor: T; rotulo: string }[]; valor: T; onEscolher: (valor: T) => void; desabilitada?: boolean }) {
  return (
    <View style={estilos.faixa}>
      {opcoes.map((opcao, indice) => {
        const marcada = opcao.valor === valor
        return (
          <Pressable key={opcao.valor} accessibilityRole="button" accessibilityLabel={opcao.rotulo} accessibilityState={{ selected: marcada, disabled: desabilitada }} disabled={desabilitada} onPress={() => onEscolher(opcao.valor)}
            style={[estilos.opcao, indice > 0 && estilos.divisa, marcada && estilos.opcaoMarcada]}>
            <Text numberOfLines={1} style={[estilos.opcaoTexto, marcada && { color: tema.sobrePrimaria }]}>{opcao.rotulo}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Lista dos atendimentos de pós-obra, com filtro por situação. */
export function PosObraDaObra({ obraId }: { obraId: string }) {
  const contexto = useContexto(obraId)
  const router = useRouter()
  const [filtro, setFiltro] = useState<SituacaoDoAtendimento | 'todos'>('todos')
  if (!contexto) return null
  const { base, obra, ver, lancar } = contexto
  if (!ver) return <SemPermissao />
  if (!obra) return <Tela titulo="Diário de pós-obra"><Faixa tom="erro" texto="Obra não encontrada no seu recorte." /></Tela>
  const todos = atendimentosDaObra(base, obraId)
  const lista = filtro === 'todos' ? todos : todos.filter((item) => item.situacao === filtro)
  const contar = (situacao: SituacaoDoAtendimento) => todos.filter((item) => item.situacao === situacao).length
  const concluida = obraConcluida(obra)
  const fim = fimDaGarantia(obra.habiteSeEm)
  const vendidos = concluida ? apartamentosVendidos(base, obraId) : []
  return (
    <Tela
      titulo="Diário de pós-obra"
      subtitulo={semGritar(obra.nome)}
      tituloMenor
      subtituloDiscreto
      compacto={false}
      filete
      rodape={lancar && concluida ? <Botao rotulo="Novo atendimento" testID="novo-atendimento" onPress={() => router.push(`/andamento/${obraId}/pos-obra/novo`)} /> : undefined}
    >
      <View style={{ gap: 8 }}>
        {!concluida ? <Faixa texto="O diário de pós-obra vale depois que a obra é concluída." /> : <Faixa tom={fim && garantiaVencida(fim, hojeLocal()) ? 'alerta' : undefined} texto={textoDaGarantia(obra.habiteSeEm)} />}
        <Faixinha valor={filtro} onEscolher={setFiltro} opcoes={[{ valor: 'todos' as const, rotulo: `Todos ${todos.length}` }, ...SITUACOES_DO_ATENDIMENTO.map((situacao) => ({ valor: situacao, rotulo: `${ROTULO_SITUACAO_ATENDIMENTO[situacao]} ${contar(situacao)}` }))]} />
        {todos.length === 0 ? <Vazio titulo="Nenhum atendimento ainda" texto="Registre aqui reparos e retrabalhos depois da obra concluída, com data e fotos." /> : null}
        {todos.length > 0 && lista.length === 0 ? <Text style={estilos.detalhe}>Nenhum atendimento nesta situação.</Text> : null}
        {lista.length ? (
          <View style={estilos.quadro}>
            <Text style={estilos.faixaDoQuadro}>Atendimentos</Text>
            {lista.map((item, indice) => {
              const custo = custoDoAtendimento(base, obraId, item.id).total
              return (
                <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={item.local} onPress={() => router.push(`/andamento/${obraId}/pos-obra/${item.id}`)} style={({ pressed }) => [estilos.linha, indice % 2 === 1 && estilos.zebra, pressed && { opacity: 0.7 }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={estilos.nome}>{item.local}</Text>
                    <Text style={estilos.detalhe} numberOfLines={2}>{[formatarDataIso(item.data), item.feito || item.pedido, item.fotos.length ? `${item.fotos.length} ${item.fotos.length === 1 ? 'foto' : 'fotos'}` : ''].filter(Boolean).join(' · ')}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Etiqueta texto={ROTULO_SITUACAO_ATENDIMENTO[item.situacao]} tom={TOM[item.situacao]} />
                    {custo > 0 ? <Text style={estilos.nome}>{formatarMoeda(custo)}</Text> : null}
                  </View>
                </Pressable>
              )
            })}
          </View>
        ) : null}
        {vendidos.length ? (
          <View style={estilos.quadro}>
            <Text style={estilos.faixaDoQuadro}>Apartamentos vendidos</Text>
            {vendidos.map((item, indice) => (
              <View key={item.unidadeId} style={[estilos.linha, indice % 2 === 1 && estilos.zebra]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={estilos.nome}>{[item.titulo, item.comprador].filter(Boolean).join(' · ')}</Text>
                  <Text style={estilos.detalhe}>{item.chavesEm ? `Chaves entregues em ${formatarDataIso(item.chavesEm)}` : 'Chaves ainda não entregues'}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </Tela>
  )
}

export function FormularioAtendimento({ obraId, atendimentoId }: { obraId: string; atendimentoId: string | null }) {
  const contexto = useContexto(obraId)
  if (!contexto) return null
  if (!contexto.ver) return <SemPermissao />
  const existente = atendimentoId ? contexto.base.atendimentosPosObra.find((item) => item.id === atendimentoId && item.obraId === obraId) : undefined
  if (atendimentoId && !existente) return <Tela titulo="Atendimento"><Faixa tom="erro" texto="Atendimento não encontrado." /></Tela>
  return <Preenchimento obraId={obraId} id={atendimentoId} somenteLeitura={!contexto.lancar} />
}

function Preenchimento({ obraId, id, somenteLeitura }: { obraId: string; id: string | null; somenteLeitura: boolean }) {
  const formulario = useFormulario()
  const router = useRouter()
  const { base, usuario } = formulario
  const existente = id ? base?.atendimentosPosObra.find((item) => item.id === id) : undefined
  const [data, setData] = useState(formatarDataIso(existente?.data ?? hojeLocal()))
  const [local, setLocal] = useState(existente?.local ?? '')
  const [pedido, setPedido] = useState(existente?.pedido ?? '')
  const [feito, setFeito] = useState(existente?.feito ?? '')
  const [quemFez, setQuemFez] = useState(existente?.quemFez ?? '')
  const [situacao, setSituacao] = useState<SituacaoDoAtendimento>(existente?.situacao ?? 'aberto')
  const [fotos, setFotos] = useState<FotoDiario[]>(existente?.fotos ?? [])
  const [erroFoto, setErroFoto] = useState<string | null>(null)
  const [fotoAberta, setFotoAberta] = useState<number | null>(null)
  const [erroPdf, setErroPdf] = useState<string | null>(null)
  if (!base || !usuario) return null
  const obra = base.obras.find((item) => item.id === obraId)
  const iso = interpretarData(data)
  const custo = existente ? custoDoAtendimento(base, obraId, existente.id) : null

  async function incluirFotos(origem: OrigemDaFoto) {
    setErroFoto(null)
    try {
      const escolha = await escolherFotos(origem)
      setErroFoto(escolha.erro ?? null)
      setFotos((atual) => [...atual, ...escolha.fotos.map((foto) => ({ ...foto, id: relogioReal().novoId(), legenda: '' }))])
    } catch {
      setErroFoto('Não foi possível incluir a foto.')
    }
  }

  async function gerarPdf() {
    if (!base || !id) return
    try {
      const salvo = base.atendimentosPosObra.find((item) => item.id === id)
      const html = atendimentoEmHtml(base, obraId, id, await fotosParaPdf(salvo?.fotos ?? []))
      if (html) await entregarPdf(html, `Pós-obra - ${obra?.nome ?? ''} - ${local}`)
    } catch (e) {
      setErroPdf(e instanceof Error ? e.message : 'Não foi possível gerar o PDF.')
    }
  }

  function salvar() {
    if (!base || !usuario) return
    const dataIso = iso && iso !== 'invalida' ? iso : ''
    void formulario.executar(salvarAtendimento(base, usuario.id, obraId, id, { data: dataIso, local, pedido, feito, quemFez, situacao, fotos }, relogioReal()))
  }

  return (
    <Tela
      titulo={existente ? 'Atendimento' : 'Novo atendimento'}
      subtitulo={obra ? semGritar(obra.nome) : undefined}
      tituloMenor
      subtituloDiscreto
      compacto={false}
      filete
      rodape={somenteLeitura ? undefined : (
        <>
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          <Botao pequeno rotulo="Salvar atendimento" testID="salvar-atendimento" desabilitado={formulario.salvando} onPress={salvar} />
        </>
      )}
    >
      <View style={{ gap: 8 }}>
        {somenteLeitura ? <Faixa texto="Seu perfil só consulta o diário." /> : null}
        <Quadro titulo="O que aconteceu">
          <View style={estilos.lado}>
            <View style={{ flex: 1 }}><CampoData baixo semRolar rotulo="Data" valor={data} onChange={setData} erro={formulario.erros.data} dica="" /></View>
            <View style={{ flex: 1.5 }}><Campo baixo semRolar rotulo="Local (apto ou área comum)" valor={local} onChange={setLocal} erro={formulario.erros.local} /></View>
          </View>
          <Campo baixo semRolar rotulo="O que foi pedido" valor={pedido} onChange={setPedido} multilinha erro={formulario.erros.pedido} />
          <Campo baixo semRolar rotulo="O que foi feito" valor={feito} onChange={setFeito} multilinha erro={formulario.erros.feito} />
          <Campo baixo semRolar rotulo="Quem fez (opcional)" valor={quemFez} onChange={setQuemFez} />
          <View style={{ gap: 2 }}>
            <Text style={estilos.rotulo}>Situação</Text>
            <Faixinha valor={situacao} onEscolher={setSituacao} opcoes={SITUACOES_DO_ATENDIMENTO.map((item) => ({ valor: item, rotulo: ROTULO_SITUACAO_ATENDIMENTO[item] }))} />
          </View>
        </Quadro>
        <Quadro titulo={fotos.length ? `Fotos (${fotos.length})` : 'Fotos'}>
          {somenteLeitura ? null : (
            <View style={estilos.lado}>
              <View style={{ flex: 1 }}><Botao pequeno rotulo="Tirar foto" variante="secundario" testID="tirar-foto" onPress={() => void incluirFotos('camera')} /></View>
              <View style={{ flex: 1 }}><Botao pequeno rotulo="Galeria" variante="secundario" testID="foto-galeria" onPress={() => void incluirFotos('galeria')} /></View>
            </View>
          )}
          {erroFoto ? <Text style={estilos.erro}>{erroFoto}</Text> : fotos.length === 0 ? <Text style={estilos.detalhe}>Antes e depois, se tiver.</Text> : null}
          {fotos.map((foto, indice) => (
            <View key={foto.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Ampliar foto ${indice + 1}`} onPress={() => setFotoAberta(indice)}>
                <FotoDoDiario foto={foto} rotulo={`Foto ${indice + 1}`} miniatura />
              </Pressable>
              <View style={{ flex: 1, gap: 4 }}>
                <Campo baixo rotulo={`Legenda ${indice + 1}`} valor={foto.legenda} onChange={(legenda) => setFotos((atual) => atual.map((item) => (item.id === foto.id ? { ...item, legenda } : item)))} />
                {somenteLeitura ? null : (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remover foto ${indice + 1}`} hitSlop={8} onPress={() => setFotos((atual) => atual.filter((item) => item.id !== foto.id))}>
                    <Text style={[estilos.link, { color: tema.perigo }]}>Remover foto</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ))}
        </Quadro>
        <VisualizadorDeFotos fotos={fotos} indice={fotoAberta} onMudar={setFotoAberta} />
        {existente ? (
          <>
            <Quadro titulo="Custo">
              {custo && custo.total > 0 ? (
                <View style={{ gap: 4 }}>
                  {custo.despesas.map((item) => <LinhaDeCusto key={item.id} nome={`${formatarDataIso(item.data)} · ${item.descricao}`} valor={item.valor} />)}
                  {custo.pedidos.map((item) => <LinhaDeCusto key={item.numero} nome={`Material · Pedido ${item.numero}`} valor={item.valor} />)}
                  <View style={estilos.total}>
                    <Text style={[estilos.nome, { flex: 1 }]}>Total</Text>
                    <Text style={estilos.nome}>{formatarMoeda(custo.total)}</Text>
                  </View>
                </View>
              ) : <Text style={estilos.detalhe}>Nenhum gasto ligado a este atendimento ainda.</Text>}
              <View style={estilos.lado}>
                <View style={{ flex: 1 }}><Botao pequeno umaLinha rotulo="Pedir material" testID="pedir-material" onPress={() => router.push(`/andamento/${obraId}/compras/novo?atendimento=${existente.id}`)} /></View>
                <View style={{ flex: 1.3 }}><Botao pequeno umaLinha rotulo="Registrar mão de obra" testID="registrar-mao-de-obra" onPress={() => router.push(`/andamento/${obraId}/despesas?atendimento=${existente.id}`)} /></View>
              </View>
            </Quadro>
            {erroPdf ? <Faixa tom="alerta" texto={erroPdf} /> : null}
            <Botao pequeno rotulo="Gerar PDF do atendimento" variante="secundario" testID="gerar-pdf-atendimento" onPress={() => void gerarPdf()} />
          </>
        ) : null}
      </View>
    </Tela>
  )
}

function LinhaDeCusto({ nome, valor }: { nome: string; valor: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Text style={[estilos.detalhe, { flex: 1 }]}>{nome}</Text>
      <Text style={estilos.detalhe}>{formatarMoeda(valor)}</Text>
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  faixa: { flexDirection: 'row', borderWidth: 1, borderColor: tema.primaria, borderRadius: 4, overflow: 'hidden', backgroundColor: tema.branco },
  opcao: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', paddingHorizontal: 3, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  divisa: { borderLeftWidth: 1, borderLeftColor: tema.primaria },
  opcaoMarcada: { backgroundColor: tema.primaria },
  opcaoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 12, textAlign: 'center' },
  quadro: { backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.fio, borderRadius: 10, overflow: 'hidden' },
  faixaDoQuadro: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, backgroundColor: tema.douradoFundo, borderLeftWidth: 5, borderLeftColor: tema.dourado, paddingHorizontal: 10, paddingVertical: 7 },
  linha: { flexDirection: 'row', gap: 8, borderTopWidth: 1, borderTopColor: tema.fio, paddingHorizontal: 12, paddingVertical: 9 },
  zebra: { backgroundColor: tema.papel },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  rotulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 12 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 12, lineHeight: 17 },
  erro: { ...tipografia.texto, color: tema.perigo, fontSize: 13 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, textDecorationLine: 'underline' },
  lado: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  total: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: tema.fio, paddingTop: 6 },
}))
