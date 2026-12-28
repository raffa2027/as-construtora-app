import { estilosDoTema } from '@/ui/estilosDoTema'
import { useIsFocused, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, AppState, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import { AudioModule, AudioQuality, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio'
import { guardarGravacao, uriParaTocar } from '@/dados/audio'
import { escolherFotos } from '@/dados/fotos'
import { useUriDaFoto } from '@/dados/usarFoto'
import { apagarMensagem, ocultaPara, conversaDaChave, enviarMensagem, marcarComoLida, mensagemParaOLeitor, mensagensDaConversa, participantesDaObra, type MensagemNaTela } from '@/domain/conversas'
import { relogioReal } from '@/domain/operacoes'
import { semGritar } from '@/domain/nomes'
import type { AnexoRecebimento, ArquivoRevisao, BaseDados, ImagemGuardada, MensagemConversa } from '@/domain/tipos'
import { EscolherAnexo, CartaoDeAnexo, LinhaDeAnexo } from '@/telas/RecebimentosTelas'
import { descartarDaFila, enviarPelaFila, useFilaDeMensagens } from '@/telas/filaDeMensagens'
import { useFormulario } from '@/telas/usarFormulario'
import { Faixa, SemPermissao } from '@/ui/componentes'
import { AvatarDoGrupo } from '@/ui/avatarDoGrupo'
import { confirmar } from '@/ui/confirmar'
import { Avatar } from '@/ui/marca'
import { tema, tipografia } from '@/ui/tema'
import { Text, TextInput } from '@/ui/texto'

const relogio = relogioReal()
const ATUALIZAR_A_CADA = 60_000
const MAXIMO_DO_AUDIO = 300
const FUNDO = '#F1EEE6'

/** Voz, não música: mono e baixa taxa. Um minuto fica perto de 0,25 MB. */
const OPCOES_DE_VOZ = {
  ...RecordingPresets.HIGH_QUALITY,
  sampleRate: 22050,
  numberOfChannels: 1,
  bitRate: 32000,
  ios: { ...RecordingPresets.HIGH_QUALITY.ios, audioQuality: AudioQuality.MEDIUM },
  web: { mimeType: 'audio/webm', bitsPerSecond: 32000 },
}

/** A cor marca o nome de quem escreveu. */
type Cor = { nome: string }
const MINHA_COR: Cor = { nome: '#2E6B1F' }
const CORES: Cor[] = ['#157A73', '#8A6D0B', '#1D5FA8', '#B45A0B', '#6A3FB5', '#B0285A', '#4A5568', '#7A4B28'].map((nome) => ({ nome }))

/** Cada pessoa da obra tem a sua cor na conversa (a mesma para todos que a veem); a minha é sempre verde. */
function corDaPessoa(base: BaseDados, obraId: string, usuarioId: string, euId: string): Cor {
  if (usuarioId === euId) return MINHA_COR
  const ids = participantesDaObra(base, obraId).map((item) => item.id).filter((id) => id !== euId).sort()
  const posicao = ids.indexOf(usuarioId)
  return CORES[(posicao < 0 ? 0 : posicao) % CORES.length]!
}

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function rotuloDoDia(iso: string): string {
  const dia = new Date(iso)
  const hoje = new Date()
  const ontem = new Date()
  ontem.setDate(hoje.getDate() - 1)
  if (dia.toDateString() === hoje.toDateString()) return 'Hoje'
  if (dia.toDateString() === ontem.toDateString()) return 'Ontem'
  return dia.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
}

function tempo(segundos: number): string {
  const total = Math.max(0, Math.round(segundos))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function Icone({ tracos, cor = tema.tinta, tamanho = 22, cheio }: { tracos: string; cor?: string; tamanho?: number; cheio?: boolean }) {
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill={cheio ? cor : 'none'} stroke={cheio ? 'none' : cor} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d={tracos} />
    </Svg>
  )
}

const ICONES = {
  relogio: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 2',
  mais: 'M12 5v14M5 12h14',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  microfone: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4',
  enviar: 'M3 11l18-8-8 18-2-8z',
  lixeira: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v6M14 11v6',
  tocar: 'M8 5v14l11-7z',
  pausar: 'M7 5h4v14H7zM13 5h4v14h-4z',
  voltar: 'M15 5l-7 7 7 7',
}

function Miniatura({ anexo, onPress }: { anexo: AnexoRecebimento; onPress: () => void }) {
  const uri = useUriDaFoto(anexo)
  return (
    <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Abrir ${anexo.nomeArquivo}`} onPress={onPress} style={estilos.miniatura}>
      {uri ? <Image source={{ uri }} style={estilos.miniaturaImagem} resizeMode="cover" /> : <ActivityIndicator color={tema.apagado} />}
    </Pressable>
  )
}

function Tocador({ uri, anexo, aoParar }: { uri: string; anexo: AnexoRecebimento; aoParar: () => void }) {
  const player = useAudioPlayer(uri)
  const status = useAudioPlayerStatus(player)
  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => undefined)
    player.play()
  }, [player])
  useEffect(() => {
    if (status.didJustFinish) {
      void player.seekTo(0)
      aoParar()
    }
  }, [status.didJustFinish, player, aoParar])
  const total = status.duration > 0 ? status.duration : anexo.duracaoSegundos ?? 0
  const andamento = total > 0 ? Math.min(1, status.currentTime / total) : 0
  return (
    <View style={estilos.audio}>
      <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? 'Pausar' : 'Tocar'} hitSlop={8} onPress={() => (status.playing ? player.pause() : player.play())} style={estilos.botaoAudio}>
        <Icone tracos={status.playing ? ICONES.pausar : ICONES.tocar} cor={tema.branco} tamanho={18} cheio />
      </Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={estilos.trilha}><View style={[estilos.trilhaCheia, { width: `${andamento * 100}%` }]} /></View>
        <Text style={estilos.tempoAudio}>{status.playing || status.currentTime > 0 ? tempo(status.currentTime) : tempo(total)}</Text>
      </View>
    </View>
  )
}

/** Áudio: o botão de tocar baixa o arquivo (se veio de outro aparelho) e toca; a barra mostra o andamento. */
function BalaoDeAudio({ anexo }: { anexo: AnexoRecebimento }) {
  const [uri, setUri] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const [ativo, setAtivo] = useState(false)

  async function tocar() {
    setFalhou(false)
    setCarregando(true)
    try {
      const encontrado = await uriParaTocar(anexo)
      if (!encontrado) setFalhou(true)
      else {
        setUri(encontrado)
        setAtivo(true)
      }
    } catch {
      setFalhou(true)
    } finally {
      setCarregando(false)
    }
  }

  if (uri && ativo) return <Tocador uri={uri} anexo={anexo} aoParar={() => setAtivo(false)} />
  return (
    <View style={estilos.audio}>
      <Pressable accessibilityRole="button" accessibilityLabel="Tocar áudio" hitSlop={8} onPress={() => (uri ? setAtivo(true) : void tocar())} style={estilos.botaoAudio}>
        {carregando ? <ActivityIndicator color={tema.branco} size="small" /> : <Icone tracos={ICONES.tocar} cor={tema.branco} tamanho={18} cheio />}
      </Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={estilos.trilha} />
        <Text style={estilos.tempoAudio}>{falhou ? 'Não foi possível abrir o áudio' : tempo(anexo.duracaoSegundos ?? 0)}</Text>
      </View>
    </View>
  )
}

function Balao({ vista, leitorId, minha, cor, mostrarNome, autor, obraId, podeApagar, aoApagar, envio, falha, aoRepetir, aoDescartar }: {
  vista: MensagemNaTela
  leitorId: string
  minha: boolean
  cor: Cor
  mostrarNome: boolean
  /** A foto pequena ao lado do balão, no grupo. */
  autor: { nome: string; foto: ImagemGuardada | null } | null
  obraId: string
  podeApagar: boolean
  aoApagar: () => void
  /** Relógio enquanto vai, ✓ quando chegou ao servidor. */
  envio: 'enviando' | 'enviada' | 'falhou'
  falha: string | null
  aoRepetir: () => void
  aoDescartar: () => void
}) {
  const router = useRouter()
  const { mensagem } = vista
  // O original só volta para o administrador, e só no que outra pessoa apagou ou no que ele tirou apenas da própria tela.
  const apagada = Boolean(mensagem.apagada) || vista.ocultaParaMim
  const podeRever = vista.conteudoMantido && (vista.ocultaParaMim || mensagem.apagada?.porId !== leitorId)
  const [revendo, setRevendo] = useState(false)
  return (
    <View style={[estilos.linhaDoBalao, minha ? { justifyContent: 'flex-end' } : null]}>
      {autor ? <Avatar nome={autor.nome} foto={autor.foto} tamanho={28} /> : null}
      <View style={[estilos.balao, minha ? estilos.meu : estilos.deOutro]}>
        {mostrarNome ? <Text style={[estilos.remetente, { color: cor.nome }]}>{mensagem.remetenteNome}</Text> : null}
        {apagada ? (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Text style={estilos.apagada}>{podeRever ? 'Mensagem apagada ·' : 'Mensagem apagada'}</Text>
            {podeRever ? (
              <Pressable accessibilityRole="button" accessibilityLabel={revendo ? 'Ocultar a mensagem apagada' : 'Ver a mensagem apagada'} hitSlop={10} onPress={() => setRevendo((atual) => !atual)}>
                <Text style={estilos.repetir}>{revendo ? 'Ocultar' : 'Ver'}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {apagada && !(podeRever && revendo) ? null : (
          <View style={{ gap: 4 }}>
            {vista.anexos.map((anexo) => (
              anexo.mime.startsWith('image/')
                ? <Miniatura key={anexo.id} anexo={anexo} onPress={() => router.push(`/andamento/${obraId}/conversas/anexo/${anexo.id}`)} />
                : anexo.mime.startsWith('audio/')
                  ? <BalaoDeAudio key={anexo.id} anexo={anexo} />
                  : <CartaoDeAnexo key={anexo.id} anexo={anexo} onAbrir={() => router.push(`/andamento/${obraId}/conversas/anexo/${anexo.id}`)} />
            ))}
            {vista.texto ? <Text style={estilos.texto}>{vista.texto}</Text> : null}
          </View>
        )}
        {envio === 'falhou' ? (
          <View style={{ gap: 4 }}>
            <Text style={[estilos.selo, { color: tema.perigo }]}>{`Não enviada. ${falha ?? ''}`}</Text>
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={aoRepetir}><Text style={estilos.repetir}>Tentar de novo</Text></Pressable>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={aoDescartar}><Text style={estilos.repetir}>Descartar</Text></Pressable>
            </View>
          </View>
        ) : null}
        <View style={estilos.pe}>
          {podeApagar ? <Pressable accessibilityRole="button" accessibilityLabel="Apagar mensagem" hitSlop={8} onPress={aoApagar}><Text style={[estilos.hora, { textDecorationLine: 'underline' }]}>Apagar</Text></Pressable> : null}
          <Text style={estilos.hora}>{hora(mensagem.criadaEm)}</Text>
          {minha && !mensagem.apagada && envio === 'enviada' ? <Text accessibilityLabel="Enviada" style={[estilos.hora, { color: cor.nome }]}>✓</Text> : null}
          {minha && envio === 'enviando' ? <View accessibilityLabel="Enviando"><Icone tracos={ICONES.relogio} cor={tema.apagado} tamanho={12} /></View> : null}
        </View>
      </View>
    </View>
  )
}

/** A barra de baixo: + e câmera, o campo, e o microfone (ou o envio, quando há o que enviar). Tocar no microfone grava; tocar em enviar manda. */
function Escrever({ aoEnviar, desabilitado }: { aoEnviar: (texto: string, anexos: ArquivoRevisao[]) => Promise<boolean>; desabilitado: boolean }) {
  const insets = useSafeAreaInsets()
  const [texto, setTexto] = useState('')
  const [anexos, setAnexos] = useState<ArquivoRevisao[]>([])
  const [anexando, setAnexando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [gravando, setGravando] = useState(false)
  const gravador = useAudioRecorder(OPCOES_DE_VOZ)
  const estado = useAudioRecorderState(gravador, 250)
  const segundos = Math.floor((estado.durationMillis ?? 0) / 1000)

  async function foto() {
    setAviso(null)
    const escolha = await escolherFotos('camera')
    if (escolha.erro) setAviso(escolha.erro)
    if (escolha.fotos.length) setAnexos((atual) => [...atual, ...escolha.fotos])
  }

  async function enviar() {
    if (await aoEnviar(texto, anexos)) {
      setTexto('')
      setAnexos([])
      setAnexando(false)
    }
  }

  async function comecar() {
    setAviso(null)
    try {
      const permissao = await AudioModule.requestRecordingPermissionsAsync()
      if (!permissao.granted) {
        setAviso('O microfone está bloqueado. Libere nos ajustes do aparelho.')
        return
      }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true })
      await gravador.prepareToRecordAsync()
      gravador.record()
      setGravando(true)
    } catch {
      setAviso('Não foi possível começar a gravar.')
    }
  }

  async function terminar(mandar: boolean) {
    const duracao = segundos
    setGravando(false)
    try {
      await gravador.stop()
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false })
      if (!mandar || !gravador.uri || duracao < 1) return
      const arquivo = await guardarGravacao(gravador.uri, duracao)
      await aoEnviar('', [arquivo])
    } catch {
      setAviso('Não foi possível guardar o áudio.')
    }
  }

  // Passou do limite: envia sozinho o que já gravou.
  useEffect(() => {
    if (!gravando || segundos < MAXIMO_DO_AUDIO) return undefined
    const espera = setTimeout(() => void terminar(true), 0)
    return () => clearTimeout(espera)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gravando, segundos])

  const temAlgo = texto.trim().length > 0 || anexos.length > 0
  return (
    <View style={[estilos.barraDeBaixo, { paddingBottom: insets.bottom + 8 }]}>
      {aviso ? <Faixa tom="erro" texto={aviso} /> : null}
      {anexos.map((arquivo, indice) => <LinhaDeAnexo key={`${arquivo.nomeArquivo}-${indice}`} anexo={arquivo} onRemover={() => setAnexos((atual) => atual.filter((_, i) => i !== indice))} />)}
      {anexando && !gravando ? <EscolherAnexo aoEscolher={(novos) => setAnexos((atual) => [...atual, ...novos])} desabilitado={desabilitado} /> : null}
      {gravando ? (
        <View style={estilos.escrever}>
          <Pressable accessibilityRole="button" accessibilityLabel="Descartar gravação" hitSlop={8} onPress={() => void terminar(false)} style={estilos.botaoRedondo}>
            <Icone tracos={ICONES.lixeira} cor={tema.perigo} />
          </Pressable>
          <View style={estilos.gravando}>
            <View style={estilos.ponto} />
            <Text style={estilos.tempoGravando}>{tempo(segundos)}</Text>
            <Text style={estilos.dicaGravando}>Gravando…</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Enviar áudio" hitSlop={8} onPress={() => void terminar(true)} style={[estilos.botaoRedondo, estilos.botaoEnviar]}>
            <Icone tracos={ICONES.enviar} cor={tema.branco} />
          </Pressable>
        </View>
      ) : (
        <View style={estilos.escrever}>
          <Pressable accessibilityRole="button" accessibilityLabel="Anexar" hitSlop={8} onPress={() => setAnexando((atual) => !atual)} style={estilos.botaoRedondo}>
            <Icone tracos={ICONES.mais} />
          </Pressable>
          <View style={estilos.campo}>
            <TextInput
              value={texto}
              onChangeText={setTexto}
              placeholder="Mensagem"
              placeholderTextColor={tema.apagado}
              multiline
              style={estilos.entrada}
              testID="campo-mensagem"
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Tirar foto" hitSlop={8} onPress={() => void foto()}>
              <Icone tracos={ICONES.camera} cor={tema.apagado} />
            </Pressable>
          </View>
          {temAlgo ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Enviar" testID="enviar-mensagem" disabled={desabilitado} onPress={() => void enviar()} style={[estilos.botaoRedondo, estilos.botaoEnviar, desabilitado && { opacity: 0.5 }]}>
              <Icone tracos={ICONES.enviar} cor={tema.branco} />
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Gravar áudio" disabled={desabilitado} onPress={() => void comecar()} style={[estilos.botaoRedondo, estilos.botaoEnviar]}>
              <Icone tracos={ICONES.microfone} cor={tema.branco} />
            </Pressable>
          )}
        </View>
      )}
    </View>
  )
}

type Item = { tipo: 'dia'; id: string; rotulo: string } | { tipo: 'mensagem'; id: string; mensagem: MensagemConversa }

/** Uma conversa no estilo do WhatsApp: balões coloridos por pessoa, fotos em miniatura, áudios, e a barra de escrever no rodapé. */
export function ConversaTela({ obraId, chave }: { obraId: string; chave: string }) {
  const formulario = useFormulario()
  const { base, usuario, atualizar, persistir, lerBase, naFila } = formulario
  const naFilaDeEnvio = useFilaDeMensagens()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const focada = useIsFocused()
  const lista = useRef<FlatList<Item>>(null)

  useEffect(() => {
    const busca = setInterval(() => {
      if (AppState.currentState === 'active') void atualizar()
    }, ATUALIZAR_A_CADA)
    return () => clearInterval(busca)
  }, [atualizar])

  const conversa = base && usuario ? conversaDaChave(base, usuario.id, obraId, chave) : null

  // Abrir a conversa (e cada mensagem que chega com ela aberta) marca como lida.
  useEffect(() => {
    if (!base || !usuario || !conversa) return
    const lida = marcarComoLida(base, usuario.id, obraId, chave)
    if (lida !== base) void persistir(lida).catch(() => undefined)
  }, [base, usuario, conversa, obraId, chave, persistir])

  const itens = useMemo<Item[]>(() => {
    if (!base || !conversa) return []
    const resultado: Item[] = []
    let ultimoDia = ''
    const gravadas = mensagensDaConversa(base, conversa.id)
    const ids = new Set(gravadas.map((item) => item.id))
    const indo = naFilaDeEnvio.map((item) => item.mensagem).filter((item) => item.conversaId === conversa.id && item.remetenteId === usuario?.id && !ids.has(item.id))
    for (const mensagem of [...gravadas, ...indo]) {
      const dia = new Date(mensagem.criadaEm).toDateString()
      if (dia !== ultimoDia) {
        resultado.push({ tipo: 'dia', id: `dia-${mensagem.id}`, rotulo: rotuloDoDia(mensagem.criadaEm) })
        ultimoDia = dia
      }
      resultado.push({ tipo: 'mensagem', id: mensagem.id, mensagem })
    }
    return resultado
  }, [base, conversa, naFilaDeEnvio, usuario?.id])

  if (!base || !usuario) return null
  if (!conversa) return <SemPermissao />

  async function enviar(texto: string, anexos: ArquivoRevisao[]): Promise<boolean> {
    const resultado = enviarMensagem(base!, usuario!.id, obraId, chave, { texto, anexos }, relogio)
    if (!resultado.ok) return formulario.executar(resultado, 'ficar')
    formulario.setErro(null)
    // Aparece na hora; a gravação segue por trás.
    enviarPelaFila(resultado.base.mensagens.find((item) => item.id === resultado.id)!, { lerBase, persistir })
    return true
  }

  async function apagar(id: string) {
    const sim = await confirmar('Apagar esta mensagem?', '', 'Apagar', 'Cancelar')
    if (sim) await formulario.executar(apagarMensagem(base!, usuario!.id, id, relogio), 'ficar')
  }

  const obra = base.obras.find((item) => item.id === obraId)
  const outro = conversa.outroId ? base.usuarios.find((item) => item.id === conversa.outroId) : null
  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* O cabeçalho é claro: a hora e a bateria ficam escuras enquanto a conversa está na frente. */}
      {focada ? <StatusBar style="dark" /> : null}
      <View style={[estilos.cabecalho, { paddingTop: insets.top + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Voltar" hitSlop={10} onPress={() => (router.canGoBack() ? router.back() : router.replace(`/andamento/${obraId}/conversas`))}>
          <Icone tracos={ICONES.voltar} cor={tema.tinta} tamanho={26} />
        </Pressable>
        {outro ? <Avatar nome={outro.nome} foto={outro.foto} tamanho={38} /> : <AvatarDoGrupo tamanho={38} />}
        <View style={{ flex: 1 }}>
          <Text style={estilos.nomeDaConversa} numberOfLines={1}>{conversa.tipo === 'grupo' ? (obra ? semGritar(obra.nome) : 'Grupo da obra') : conversa.titulo}</Text>
          <Text style={estilos.subtitulo} numberOfLines={1}>
            {conversa.tipo === 'grupo' ? `Grupo da obra · ${conversa.participantes.length} pessoas` : semGritar(obra?.nome ?? '')}
          </Text>
        </View>
      </View>
      <FlatList
        ref={lista}
        data={itens}
        keyExtractor={(item) => item.id}
        style={{ flex: 1 }}
        contentContainerStyle={estilos.conteudo}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'on-drag' : 'none'}
        onContentSizeChange={() => lista.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={<View style={{ padding: 16 }}><Faixa texto="Nenhuma mensagem ainda. Escreva a primeira." /></View>}
        ListFooterComponent={formulario.erro ? <Faixa tom="erro" texto={formulario.erro} /> : undefined}
        renderItem={({ item }) => {
          if (item.tipo === 'dia') return <View style={estilos.dia}><Text style={estilos.diaTexto}>{item.rotulo}</Text></View>
          const mensagem = item.mensagem
          const minha = mensagem.remetenteId === usuario.id
          const pendente = naFilaDeEnvio.find((outra) => outra.mensagem.id === mensagem.id)
          const gravada = base.mensagens.some((outra) => outra.id === mensagem.id)
          const envio = !gravada && pendente?.falha ? 'falhou' : !gravada || naFila('mensagens_conversa', mensagem.id) ? 'enviando' : 'enviada'
          return (
            <Balao leitorId={usuario.id}
              envio={envio}
              falha={pendente?.falha ?? null}
              aoRepetir={() => enviarPelaFila(mensagem, { lerBase, persistir })}
              aoDescartar={() => descartarDaFila(mensagem.id)}
              vista={mensagemParaOLeitor(base, usuario.id, mensagem)}
              minha={minha}
              cor={corDaPessoa(base, obraId, mensagem.remetenteId, usuario.id)}
              mostrarNome={!minha && conversa.tipo === 'grupo'}
              autor={!minha && conversa.tipo === 'grupo' ? { nome: mensagem.remetenteNome, foto: base.usuarios.find((item) => item.id === mensagem.remetenteId)?.foto ?? null } : null}
              obraId={obraId}
              podeApagar={gravada && !mensagem.apagada && !ocultaPara(base, usuario.id, mensagem.id) && (minha || usuario.administradorGeral)}
              aoApagar={() => void apagar(mensagem.id)}
            />
          )
        }}
      />
      <Escrever aoEnviar={enviar} desabilitado={false} />
    </KeyboardAvoidingView>
  )
}

const estilos = estilosDoTema(() => ({
  tela: { flex: 1, backgroundColor: FUNDO },
  cabecalho: { backgroundColor: tema.branco, borderBottomWidth: 2, borderBottomColor: tema.primaria, paddingHorizontal: 12, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  nomeDaConversa: { ...tipografia.titulo, color: tema.tinta, fontSize: 17 },
  subtitulo: { ...tipografia.texto, color: tema.apagado, fontSize: 12 },
  conteudo: { paddingHorizontal: 10, paddingVertical: 10, gap: 4 },
  dia: { alignItems: 'center', marginVertical: 8 },
  diaTexto: { ...tipografia.texto, color: tema.apagado, fontSize: 12, backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.fio, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3, overflow: 'hidden' },
  linhaDoBalao: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginVertical: 1 },
  balao: { maxWidth: '82%', minWidth: 72, borderRadius: 14, borderWidth: 1, paddingHorizontal: 10, paddingTop: 6, paddingBottom: 4, gap: 4 },
  meu: { backgroundColor: '#F1E6C9', borderColor: '#E0D0A6', borderTopRightRadius: 3 },
  deOutro: { backgroundColor: tema.branco, borderColor: tema.fio, borderTopLeftRadius: 3 },
  remetente: { ...tipografia.titulo, fontSize: 13 },
  texto: { ...tipografia.texto, color: tema.tinta, fontSize: 16, lineHeight: 22 },
  apagada: { ...tipografia.texto, color: tema.apagado, fontSize: 14, fontStyle: 'italic' },
  repetir: { ...tipografia.titulo, color: tema.tinta, fontSize: 13, textDecorationLine: 'underline' },
  selo: { ...tipografia.texto, color: tema.alerta, fontSize: 12 },
  pe: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8 },
  hora: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  miniatura: { width: 220, height: 220, borderRadius: 9, overflow: 'hidden', backgroundColor: tema.suave, alignItems: 'center', justifyContent: 'center' },
  miniaturaImagem: { width: 220, height: 220 },
  audio: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 190, paddingVertical: 2 },
  botaoAudio: { width: 36, height: 36, borderRadius: 18, backgroundColor: tema.primaria, alignItems: 'center', justifyContent: 'center' },
  trilha: { height: 4, borderRadius: 2, backgroundColor: 'rgba(0,0,0,0.15)', overflow: 'hidden' },
  trilhaCheia: { height: 4, backgroundColor: tema.apagado },
  tempoAudio: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  barraDeBaixo: { backgroundColor: tema.branco, borderTopWidth: 1, borderTopColor: tema.fio, paddingHorizontal: 8, paddingTop: 8, gap: 6 },
  escrever: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  botaoRedondo: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  botaoEnviar: { backgroundColor: tema.primaria },
  campo: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 10, backgroundColor: tema.branco, borderRadius: 21, borderWidth: 1, borderColor: tema.fio, paddingHorizontal: 14, paddingVertical: 8, minHeight: 42 },
  entrada: { flex: 1, ...tipografia.texto, color: tema.tinta, fontSize: 16, maxHeight: 120, padding: 0 },
  gravando: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: tema.branco, borderRadius: 21, borderWidth: 1, borderColor: tema.fio, paddingHorizontal: 14, minHeight: 42 },
  ponto: { width: 10, height: 10, borderRadius: 5, backgroundColor: tema.perigo },
  tempoGravando: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  dicaGravando: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
}))
