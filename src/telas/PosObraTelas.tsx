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
import { obrasVisiveis, pode } from '@/domain/permissoes'
import { atendimentosDaObra, custoDoAtendimento, ROTULO_SITUACAO_ATENDIMENTO, salvarAtendimento, SITUACOES_DO_ATENDIMENTO } from '@/domain/posObra'
import { obraConcluida, type FotoDiario, type SituacaoDoAtendimento } from '@/domain/tipos'
import { useSessao } from '@/estado/sessao'
import { FotoDoDiario, VisualizadorDeFotos } from '@/telas/DiarioTelas'
import { hojeLocal } from '@/telas/hoje'
import { useFormulario } from '@/telas/usarFormulario'
import { Botao, Campo, CampoData, Faixa, SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { Etiqueta, Linha, Lista } from '@/ui/lista'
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

function Chip({ texto, marcado, onPress }: { texto: string; marcado: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={texto} accessibilityState={{ selected: marcado }} onPress={onPress} style={[estilos.chip, marcado && estilos.chipMarcado]}>
      <Text style={[estilos.chipTexto, marcado && { color: tema.sobrePrimaria }]}>{texto}</Text>
    </Pressable>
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
  return (
    <Tela
      titulo="Diário de pós-obra"
      subtitulo={obra.nome}
      rodape={lancar && concluida ? <Botao rotulo="Novo atendimento" testID="novo-atendimento" onPress={() => router.push(`/andamento/${obraId}/pos-obra/novo`)} /> : undefined}
    >
      {!concluida ? <Faixa texto="O diário de pós-obra vale depois que a obra é concluída." /> : null}
      <View style={estilos.chips}>
        <Chip texto={`Todos ${todos.length}`} marcado={filtro === 'todos'} onPress={() => setFiltro('todos')} />
        {SITUACOES_DO_ATENDIMENTO.map((situacao) => <Chip key={situacao} texto={`${ROTULO_SITUACAO_ATENDIMENTO[situacao]} ${contar(situacao)}`} marcado={filtro === situacao} onPress={() => setFiltro(situacao)} />)}
      </View>
      {todos.length === 0 ? <Vazio titulo="Nenhum atendimento ainda" texto="Registre aqui reparos e retrabalhos depois da obra concluída, com data e fotos." /> : null}
      {todos.length > 0 && lista.length === 0 ? <Text style={estilos.detalhe}>Nenhum atendimento nesta situação.</Text> : null}
      {lista.length ? (
        <Lista>
          {lista.map((item, indice) => (
            <Linha
              key={item.id}
              primeira={indice === 0}
              titulo={item.local}
              detalhe={[formatarDataIso(item.data), item.feito || item.pedido, custoDoAtendimento(base, obraId, item.id).total > 0 ? formatarMoeda(custoDoAtendimento(base, obraId, item.id).total) : '', item.fotos.length ? `${item.fotos.length} ${item.fotos.length === 1 ? 'foto' : 'fotos'}` : ''].filter(Boolean).join(' · ')}
              direita={<Etiqueta texto={ROTULO_SITUACAO_ATENDIMENTO[item.situacao]} tom={TOM[item.situacao]} />}
              onPress={() => router.push(`/andamento/${obraId}/pos-obra/${item.id}`)}
            />
          ))}
        </Lista>
      ) : null}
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
      subtitulo={obra?.nome}
      rodape={somenteLeitura ? undefined : (
        <>
          {formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : null}
          <Botao rotulo="Salvar atendimento" testID="salvar-atendimento" desabilitado={formulario.salvando} onPress={salvar} />
        </>
      )}
    >
      {somenteLeitura ? <Faixa texto="Seu perfil só consulta o diário." /> : null}
      <CampoData semRolar rotulo="Data" valor={data} onChange={setData} erro={formulario.erros.data} />
      <Campo semRolar rotulo="Local (apartamento ou área comum)" valor={local} onChange={setLocal} erro={formulario.erros.local} />
      <Campo semRolar rotulo="O que foi pedido" valor={pedido} onChange={setPedido} multilinha erro={formulario.erros.pedido} />
      <Campo semRolar rotulo="O que foi feito" valor={feito} onChange={setFeito} multilinha erro={formulario.erros.feito} />
      <Campo semRolar rotulo="Quem fez (opcional)" valor={quemFez} onChange={setQuemFez} />
      <Text style={estilos.titulo}>Situação</Text>
      <View style={estilos.chips}>
        {SITUACOES_DO_ATENDIMENTO.map((item) => <Chip key={item} texto={ROTULO_SITUACAO_ATENDIMENTO[item]} marcado={situacao === item} onPress={() => setSituacao(item)} />)}
      </View>
      <Text style={estilos.titulo}>Fotos</Text>
      {somenteLeitura ? null : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Botao rotulo="Tirar foto" variante="secundario" testID="tirar-foto" onPress={() => void incluirFotos('camera')} />
          <Botao rotulo="Galeria" variante="secundario" testID="foto-galeria" onPress={() => void incluirFotos('galeria')} />
        </View>
      )}
      {erroFoto ? <Text style={estilos.erro}>{erroFoto}</Text> : <Text style={estilos.detalhe}>Antes e depois, se tiver.</Text>}
      {fotos.map((foto, indice) => (
        <View key={foto.id} style={[estilos.bloco, { flexDirection: 'row', gap: 10, alignItems: 'flex-start' }]}>
          <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Ampliar foto ${indice + 1}`} onPress={() => setFotoAberta(indice)}>
            <FotoDoDiario foto={foto} rotulo={`Foto ${indice + 1}`} miniatura />
          </Pressable>
          <View style={{ flex: 1, gap: 4 }}>
            <Campo rotulo={`Legenda ${indice + 1}`} valor={foto.legenda} onChange={(legenda) => setFotos((atual) => atual.map((item) => (item.id === foto.id ? { ...item, legenda } : item)))} />
            {somenteLeitura ? null : (
              <Pressable accessibilityRole="button" accessibilityLabel={`Remover foto ${indice + 1}`} onPress={() => setFotos((atual) => atual.filter((item) => item.id !== foto.id))}>
                <Text style={[estilos.link, { color: tema.perigo }]}>Remover foto</Text>
              </Pressable>
            )}
          </View>
        </View>
      ))}
      <VisualizadorDeFotos fotos={fotos} indice={fotoAberta} onMudar={setFotoAberta} />
      {existente ? (
        <>
          {erroPdf ? <Faixa tom="alerta" texto={erroPdf} /> : null}
          <Botao rotulo="Gerar PDF do atendimento" variante="secundario" testID="gerar-pdf-atendimento" onPress={() => void gerarPdf()} />
        </>
      ) : null}
      <Text style={estilos.titulo}>Custo</Text>
      {custo && custo.total > 0 ? (
        <View style={estilos.bloco}>
          {custo.despesas.map((item) => <Text key={item.id} style={estilos.detalhe}>{`${formatarDataIso(item.data)} · ${item.descricao} · ${formatarMoeda(item.valor)}`}</Text>)}
          {custo.pedidos.map((item) => <Text key={item.numero} style={estilos.detalhe}>{`Material · Pedido ${item.numero} · ${formatarMoeda(item.valor)}`}</Text>)}
          <Text style={estilos.titulo}>{`Total: ${formatarMoeda(custo.total)}`}</Text>
        </View>
      ) : <Text style={estilos.detalhe}>Nenhum gasto ligado a este atendimento ainda. Ao lançar a despesa ou o pedido, escolha este atendimento.</Text>}
      <Text style={estilos.detalhe}>Material comprado: use Pedidos de compra. Mão de obra e outros serviços deste atendimento: use Despesas da obra, que ficam marcadas como pós-obra.</Text>
      <Botao rotulo="Ir para os pedidos de compra" variante="secundario" testID="ir-pedidos-compra" onPress={() => router.push(`/andamento/${obraId}/compras`)} />
      <Botao rotulo="Ir para as despesas da obra" variante="secundario" testID="ir-despesas-obra" onPress={() => router.push(`/andamento/${obraId}/despesas`)} />
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: tema.borda, backgroundColor: tema.branco },
  chipMarcado: { backgroundColor: tema.primaria, borderColor: tema.primaria },
  chipTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  erro: { ...tipografia.texto, color: tema.perigo, fontSize: 13 },
  link: { ...tipografia.titulo, color: tema.primaria, fontSize: 14 },
  bloco: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, paddingVertical: 8, paddingHorizontal: 12, gap: 4 },
}))
