import { estilosDoTema } from '@/ui/estilosDoTema'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { arquivarObraNasConversas, mensagemParaOLeitor, obraArquivada, naoLidasDaObra, resumosDasConversas, totalDeNaoLidas, type ResumoDaConversa, ocultaPara } from '@/domain/conversas'
import { semGritar } from '@/domain/nomes'
import { itensDoMenuDaObra } from '@/domain/menu'
import { obrasVisiveis } from '@/domain/permissoes'
import { VisorDeAnexo } from '@/telas/RecebimentosTelas'
import { useFormulario } from '@/telas/usarFormulario'
import { useMenuNoCelular } from '@/telas/MenuNoCelular'
import { SemPermissao, Tela, Vazio } from '@/ui/componentes'
import { ficha, SecaoDaFicha } from '@/ui/ficha'
import { AvatarDoGrupo } from '@/ui/avatarDoGrupo'
import { Avatar } from '@/ui/marca'
import { MenuLateral } from '@/ui/menuLateral'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

/** Hora da mensagem; de outro dia, com a data na frente. */
function quando(iso: string): string {
  const data = new Date(iso)
  const hora = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const hoje = new Date()
  if (data.toDateString() === hoje.toDateString()) return hora
  return `${data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hora}`
}

/** As conversas de uma obra, em linhas de ficha. Dentro da obra, o grupo vem separado das diretas; no menu principal, o bloco leva o nome da obra. */
function ListaDeConversas({ obraId, porObra, concluida, arquivada }: { obraId: string; porObra?: boolean; concluida?: boolean; arquivada?: boolean }) {
  const formulario = useFormulario()
  const { base, usuario } = formulario
  const router = useRouter()
  const [escolha, setEscolha] = useState<boolean | null>(null)
  if (!base || !usuario) return null
  const nomeDaObra = semGritar(base.obras.find((item) => item.id === obraId)?.nome ?? '')
  const resumos = resumosDasConversas(base, usuario.id, obraId)
  const novas = resumos.reduce((soma, item) => soma + item.naoLidas, 0)

  function linha(resumo: ResumoDaConversa) {
    const ultima = resumo.ultima
    const previa = ultima ? (ultima.apagada || ocultaPara(base!, usuario!.id, ultima.id) ? 'Mensagem apagada' : ultima.texto || (ultima.anexos.length ? 'Anexo' : '')) : 'Nenhuma mensagem ainda'
    const quem = ultima && resumo.tipo === 'grupo' && ultima.remetenteId !== usuario!.id ? `${ultima.remetenteNome}: ` : ultima?.remetenteId === usuario!.id ? 'Você: ' : ''
    const grupo = resumo.tipo === 'grupo'
    const titulo = grupo ? (porObra ? 'Grupo da obra' : nomeDaObra) : resumo.titulo
    const outro = grupo ? null : base!.usuarios.find((item) => item.id === resumo.outroId)
    return (
      <Pressable
        key={resumo.id}
        accessibilityRole="button"
        accessibilityLabel={resumo.naoLidas > 0 ? `${titulo}, ${resumo.naoLidas} novas` : titulo}
        onPress={() => router.push(`/andamento/${obraId}/conversas/${resumo.chave}`)}
        style={({ pressed }) => [estilos.conversa, pressed && { opacity: 0.6 }]}
      >
        {grupo ? <AvatarDoGrupo tamanho={46} /> : <Avatar nome={resumo.titulo} foto={outro?.foto ?? null} tamanho={46} />}
        {/* O fio começa depois da foto. */}
        <View style={estilos.texto}>
          <View style={{ flex: 1 }}>
            <Text style={[ficha.forte, { fontSize: 16 }]} numberOfLines={1}>{titulo}</Text>
            <Text style={[ficha.detalhe, { fontSize: 13 }]} numberOfLines={1}>{`${quem}${previa}`}</Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 3 }}>
            {ultima ? <Text style={[ficha.detalhe, resumo.naoLidas > 0 && estilos.horaNova]}>{quando(ultima.criadaEm)}</Text> : null}
            {resumo.naoLidas > 0 ? <Text style={estilos.novas}>{resumo.naoLidas}</Text> : null}
          </View>
        </View>
      </Pressable>
    )
  }

  const grupo = resumos.filter((item) => item.tipo === 'grupo')
  const diretas = resumos.filter((item) => item.tipo !== 'grupo')
  if (porObra) {
    // Obra sem nenhuma conversa começa fechada, para a tela ficar curta. O toque no nome abre e fecha.
    const aberto = escolha ?? (Boolean(arquivada) || (!concluida && resumos.some((item) => item.ultima)))
    return (
      <View style={estilos.quadro}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={novas > 0 ? `${nomeDaObra}, ${novas} novas` : nomeDaObra}
          accessibilityState={{ expanded: aberto }}
          onPress={() => setEscolha(!aberto)}
          style={({ pressed }) => [estilos.nomeDoQuadro, concluida && estilos.nomeDeConcluida, pressed && { opacity: 0.7 }]}
        >
          <Text style={[estilos.obra, concluida && { fontSize: 15.5 }]}>{nomeDaObra}</Text>
          {novas > 0 ? <Text style={estilos.novas}>{novas}</Text> : null}
          <Text style={estilos.seta}>{aberto ? '▾' : '▸'}</Text>
        </Pressable>
        {aberto ? (resumos.length ? resumos.map(linha) : <View style={ficha.bloco}><Text style={ficha.detalhe}>Você não participa das conversas desta obra.</Text></View>) : null}
        {/* Com mensagem nova não se arquiva: ela ficaria escondida. */}
        {aberto && concluida && novas === 0 ? (
          <Pressable
            accessibilityRole="button"
            testID={arquivada ? `desarquivar-${obraId}` : `arquivar-${obraId}`}
            onPress={() => void formulario.executar(
              { ok: true, base: arquivarObraNasConversas(base, usuario.id, obraId, arquivada ? '' : new Date().toISOString()) },
              'ficar',
              arquivada ? 'Obra desarquivada.' : 'Obra arquivada.',
            )}
            style={({ pressed }) => [estilos.acao, pressed && { opacity: 0.6 }]}
          >
            <Text style={estilos.textoDaAcao}>{arquivada ? 'Desarquivar' : 'Arquivar obra'}</Text>
          </Pressable>
        ) : null}
      </View>
    )
  }
  if (resumos.length === 0) return <View style={ficha.bloco}><Text style={ficha.detalhe}>Você não participa das conversas desta obra.</Text></View>
  return (
    <View>
      {grupo.length ? <SecaoDaFicha titulo="Grupo da obra" /> : null}
      {grupo.map(linha)}
      {diretas.length ? <SecaoDaFicha titulo="Conversas diretas" direita={String(diretas.length)} /> : null}
      {diretas.map(linha)}
    </View>
  )
}

const ehConcluida = (status: string) => status === 'OBRA CONCLUÍDA' || status === 'EMPREENDIMENTO FINALIZADO'

/** Menu principal: as conversas de todas as obras da pessoa, cada obra separada, as com mensagem nova em cima. */
export function ConversasDasObras() {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  const [verConcluidas, setVerConcluidas] = useState(false)
  const menu = useMenuNoCelular()
  if (!base || !usuario || !perfil) return null
  const obras = obrasVisiveis(base, usuario, perfil)
    .map((obra) => ({ obra, novas: naoLidasDaObra(base, usuario.id, obra.id) }))
    .sort((a, b) => b.novas - a.novas || a.obra.nome.localeCompare(b.obra.nome, 'pt-BR'))
  const total = totalDeNaoLidas(base, usuario.id)
  // As concluídas ficam juntas no fim, fechadas, para não encher a tela com o tempo.
  const emAndamento = obras.filter(({ obra }) => !ehConcluida(obra.status))
  const todasConcluidas = obras.filter(({ obra }) => ehConcluida(obra.status))
  const concluidas = todasConcluidas.filter(({ obra }) => !obraArquivada(base, usuario.id, obra.id))
  const arquivadas = todasConcluidas.length - concluidas.length
  const novasNasConcluidas = concluidas.reduce((soma, item) => soma + item.novas, 0)
  return (
    <Tela titulo="Conversas" lateral={menu} tituloMenor subtituloDiscreto compacto={false} filete subtitulo={total > 0 ? `${total} ${total === 1 ? 'mensagem nova' : 'mensagens novas'}` : 'Cada obra tem o seu grupo e as conversas diretas.'}>
      <View style={{ gap: 14 }}>
        {obras.length === 0 ? <Vazio titulo="Nenhuma obra" texto="As conversas ficam dentro de cada obra. Você ainda não está em nenhuma." /> : null}
        {emAndamento.map(({ obra }) => <ListaDeConversas key={obra.id} obraId={obra.id} porObra />)}
        {concluidas.length ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: verConcluidas }}
            testID="obras-concluidas"
            onPress={() => setVerConcluidas((atual) => !atual)}
            style={({ pressed }) => [estilos.grupoDeConcluidas, pressed && { opacity: 0.7 }]}
          >
            <Text style={[ficha.coluna, { flex: 1, fontSize: 12 }]}>{`Obras concluídas (${concluidas.length})`}</Text>
            {novasNasConcluidas > 0 ? <Text style={estilos.novas}>{novasNasConcluidas}</Text> : null}
            <Text style={estilos.seta}>{verConcluidas ? '▾' : '▸'}</Text>
          </Pressable>
        ) : null}
        {verConcluidas ? concluidas.map(({ obra }) => <ListaDeConversas key={obra.id} obraId={obra.id} porObra concluida />) : null}
        {arquivadas > 0 ? (
          <Pressable accessibilityRole="button" testID="obras-arquivadas" onPress={() => router.push('/conversas-arquivadas')} style={({ pressed }) => [estilos.botaoArquivadas, pressed && { opacity: 0.6 }]}>
            <Text style={estilos.textoDoBotao}>{`Obras arquivadas (${arquivadas}) ›`}</Text>
          </Pressable>
        ) : null}
      </View>
    </Tela>
  )
}

/** As obras que a pessoa tirou da própria lista, para rever ou desarquivar. */
export function ConversasArquivadas() {
  const { base, usuario, perfil } = useFormulario()
  const menu = useMenuNoCelular()
  if (!base || !usuario || !perfil) return null
  const obras = obrasVisiveis(base, usuario, perfil)
    .filter((obra) => ehConcluida(obra.status) && obraArquivada(base, usuario.id, obra.id))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return (
    <Tela titulo="Obras arquivadas" lateral={menu} tituloMenor subtituloDiscreto compacto={false} filete subtitulo="Saem só da sua lista de conversas.">
      <View style={{ gap: 14 }}>
        {obras.length === 0 ? <Vazio titulo="Nenhuma obra arquivada" texto="Obra concluída pode ser arquivada na tela de conversas." /> : null}
        {obras.map((obra) => <ListaDeConversas key={obra.id} obraId={obra.id} porObra concluida arquivada />)}
      </View>
    </Tela>
  )
}

/** Dentro da obra: o grupo da obra e as conversas diretas com quem atua nela. */
export function ConversasDaObra({ obraId }: { obraId: string }) {
  const { base, usuario, perfil } = useFormulario()
  const router = useRouter()
  if (!base || !usuario || !perfil) return null
  const obra = obrasVisiveis(base, usuario, perfil).find((item) => item.id === obraId)
  if (!obra) return <SemPermissao />
  return (
    <Tela
      titulo="Conversas"
      subtitulo={semGritar(obra.nome)}
      tituloMenor
      subtituloDiscreto
      compacto={false}
      filete
      lateral={<MenuLateral itens={itensDoMenuDaObra(base, usuario, perfil, obraId)} ativo="conversas" onAbrir={(item) => router.push(item.rota)} />}
    >
      <View style={ficha.folha}>
        <ListaDeConversas obraId={obraId} />
      </View>
    </Tela>
  )
}

export function VerAnexoDaConversa({ obraId, anexoId }: { obraId: string; anexoId: string }) {
  const { base, usuario } = useFormulario()
  if (!base || !usuario) return null
  const mensagem = base.mensagens.find((item) => item.obraId === obraId && [...item.anexos, ...(base.mensagensApagadas.find((original) => original.id === item.id)?.anexos ?? [])].some((anexo) => anexo.id === anexoId))
  const vista = mensagem ? mensagemParaOLeitor(base, usuario.id, mensagem) : null
  const anexo = vista?.anexos.find((item) => item.id === anexoId)
  return <VisorDeAnexo anexo={anexo} subtitulo={mensagem ? `Mensagem de ${mensagem.remetenteNome}` : ''} permitido={Boolean(anexo)} />
}

const estilos = estilosDoTema(() => ({
  quadro: { backgroundColor: tema.papel, borderWidth: 1, borderColor: tema.fio, borderRadius: 10, overflow: 'hidden' },
  nomeDoQuadro: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tema.douradoFundo, borderLeftWidth: 5, borderLeftColor: tema.dourado, paddingHorizontal: 12, paddingVertical: 13 },
  nomeDeConcluida: { backgroundColor: tema.papel, borderLeftColor: tema.fio },
  grupoDeConcluidas: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 2, borderTopColor: tema.primaria, paddingTop: 14, paddingBottom: 2, paddingHorizontal: 4, marginTop: 8 },
  acao: { alignItems: 'flex-end', paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: tema.fio },
  textoDaAcao: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, textDecorationLine: 'underline' },
  botaoArquivadas: { alignItems: 'center', backgroundColor: tema.papel, borderWidth: 1, borderColor: tema.fio, borderRadius: 4, paddingVertical: 12 },
  textoDoBotao: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  obra: { ...tipografia.titulo, color: tema.tinta, fontSize: 17, flex: 1 },
  seta: { ...tipografia.titulo, color: tema.douradoTexto, fontSize: 14 },
  conversa: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14 },
  texto: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11, paddingRight: 14, borderBottomWidth: 1, borderBottomColor: tema.fio },
  horaNova: { ...tipografia.titulo, color: tema.douradoTexto, fontSize: 12 },
  novas: { ...tipografia.titulo, color: tema.branco, backgroundColor: tema.destaqueForte, fontSize: 11, minWidth: 20, textAlign: 'center', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
}))
