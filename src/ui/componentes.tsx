import { estilosDoTema } from '@/ui/estilosDoTema'
import { Stack, useFocusEffect, usePathname, useRouter } from 'expo-router'
import { createContext, isValidElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type ComponentType, type ComponentRef, type ReactNode, type RefObject } from 'react'
import { erroAoSairDaData, erroDaDataDigitada, erroDaHora, lerQuantidade, mascararData, mascararHora, mascararQuantidade, mascararValor, quantidadeParaTexto, sufixoDaQuantidade } from '@/domain/datas'
import { useSessao } from '@/estado/sessao'
import { Calendario, IconeCalendario } from '@/ui/calendario'
import { Avatar, Marca } from '@/ui/marca'
import { GavetaDoMenu, LARGURA_DO_MENU_FIXO } from '@/ui/gavetaDoMenu'
import { avisosDoMenu } from '@/ui/menuLateral'
import {
  Keyboard,
  Animated,
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  useWindowDimensions,
  View,
  type KeyboardTypeOptions,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { tema, tipografia, varianteDoFundo } from '@/ui/tema'
import { Text, TextInput, type InstanciaCampo } from '@/ui/texto'

const InterruptorNativo = Switch as ComponentType<ComponentProps<typeof Switch> & { activeThumbColor?: string; activeTrackColor?: string }>

/** Deixa o campo em foco subir para o topo da área visível, acima do teclado. */
type InstanciaRolagem = ComponentRef<typeof ScrollView>
const RolagemDaTela = createContext<RefObject<InstanciaRolagem | null> | null>(null)

/** Fica dentro da Tela: toda vez que `quando` muda para algo preenchido, a tela rola até o topo. Serve para um formulário que abre lá em cima. */
export function RolarParaOTopoQuando({ quando }: { quando: unknown }) {
  const rolagem = useContext(RolagemDaTela)
  useEffect(() => {
    if (quando) rolagem?.current?.scrollTo({ y: 0, animated: true })
  }, [quando, rolagem])
  return null
}

/** Fica dentro da Tela: toda vez que `quando` muda, a tela rola até o fim. Serve para uma conversa, onde o mais novo fica embaixo. */
export function RolarParaOFimQuando({ quando }: { quando: unknown }) {
  const rolagem = useContext(RolagemDaTela)
  useEffect(() => {
    const espera = setTimeout(() => rolagem?.current?.scrollToEnd({ animated: false }), 80)
    return () => clearTimeout(espera)
  }, [quando, rolagem])
  return null
}

export function Tela({
  titulo,
  subtitulo,
  seletor,
  voltar = true,
  acao,
  fixo,
  rodape,
  lateral,
  onSair,
  compacto: compactoEscolhido,
  filete,
  subtituloDiscreto,
  tituloMenor,
  larga,
  children,
}: {
  titulo: string
  subtitulo?: string
  /** No cabeçalho grande, à direita do subtítulo. */
  seletor?: ReactNode
  /** Cabeçalho baixo (padrão nas telas com Voltar): marca (leva ao início) e Voltar numa linha fina e o título (até duas linhas) logo abaixo. O subtítulo vai para o começo do conteúdo. */
  compacto?: boolean
  /** Filete dourado sob o cabeçalho. */
  filete?: boolean
  /** Subtítulo menor no cabeçalho grande. */
  subtituloDiscreto?: boolean
  /** Título longo no cabeçalho grande: letra menor, para caber numa linha. */
  tituloMenor?: boolean
  /** Conteúdo mais largo, para as listas em colunas no computador. */
  larga?: boolean
  voltar?: boolean
  acao?: ReactNode
  /** Fica parado abaixo do cabeçalho enquanto o conteúdo rola. */
  fixo?: ReactNode
  /** Fica parado no pé da tela, como o botão de salvar. */
  rodape?: ReactNode
  /** Menu à esquerda do conteúdo. No celular ele sai do lado e abre por cima, pelo ☰ ou arrastando da borda. */
  lateral?: ReactNode
  /** Com o menu aberto por cima, o Sair fica no fim dele. */
  onSair?: () => void
  children: ReactNode
}) {
  const router = useRouter()
  // Todas as telas com Voltar usam o cabeçalho baixo; só a inicial e o login mantêm o grande.
  const compacto = compactoEscolhido ?? voltar
  const naInicio = usePathname() === '/'
  const insets = useSafeAreaInsets()
  const { usuario, pendentes, erroDeEnvio, enviarAgora, descartarPendencias } = useSessao()
  const rolagem = useRef<InstanciaRolagem>(null)
  // Com o teclado aberto sobra pouco espaço: some o título grande e o botão do pé, e o teclado fecha ao rolar a tela.
  const [teclado, setTeclado] = useState(false)
  useEffect(() => {
    const abrir = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setTeclado(true))
    const fechar = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setTeclado(false))
    return () => {
      abrir.remove()
      fechar.remove()
    }
  }, [])

  const { width } = useWindowDimensions()
  const porCima = !!lateral && width < LARGURA_DO_MENU_FIXO
  // No navegador o arrasto da borda já é do próprio navegador: lá, só o ☰.
  const arrasta = porCima && Platform.OS !== 'web'
  const [menuAberto, setMenuAberto] = useState(false)
  const [deslize] = useState(() => new Animated.Value(0))
  const fecharMenu = useCallback(() => setMenuAberto(false), [])
  useEffect(() => {
    if (!menuAberto) return
    deslize.setValue(0)
    Animated.timing(deslize, { toValue: 1, duration: 180, useNativeDriver: Platform.OS !== 'web' }).start()
    // No Android, o voltar do aparelho fecha o menu antes de sair da tela.
    const voltarDoAparelho = BackHandler.addEventListener('hardwareBackPress', () => { setMenuAberto(false); return true })
    return () => voltarDoAparelho.remove()
  }, [menuAberto, deslize])
  // Saindo da tela, o menu não fica aberto para a volta.
  useFocusEffect(useCallback(() => () => setMenuAberto(false), []))
  const [puxarParaAbrir, puxarParaFechar] = useMemo(() => [
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => g.x0 < 40 && g.dx > 12 && g.dx > Math.abs(g.dy) * 1.5,
      onPanResponderGrant: () => setMenuAberto(true),
    }),
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => g.dx < -20 && -g.dx > Math.abs(g.dy) * 1.5,
      onPanResponderGrant: () => setMenuAberto(false),
    }),
  ], [])
  const avisos = porCima && isValidElement<Parameters<typeof avisosDoMenu>[0]>(lateral) ? avisosDoMenu(lateral.props) : 0
  const gaveta = useMemo(() => ({ fechar: fecharMenu, titulo: usuario?.nome ?? '', subtitulo, onSair }), [fecharMenu, usuario?.nome, subtitulo, onSair])
  return (
    <KeyboardAvoidingView style={estilos.fundo} {...(arrasta && !menuAberto ? puxarParaAbrir.panHandlers : null)}>
      {/* O voltar pelo dedo do iPhone usa a mesma borda: nas telas com menu, quem responde é o menu. */}
      {lateral ? <Stack.Screen options={{ gestureEnabled: !arrasta }} /> : null}
      <View style={[estilos.barra, { paddingTop: insets.top + 10 }, teclado && { paddingBottom: 6 }, filete && { borderBottomWidth: 4, borderBottomColor: tema.dourado }]}>
        <View style={estilos.barraLinha}>
          <View style={estilos.marcaLinha}>
            {porCima ? (
              <Pressable accessibilityRole="button" accessibilityLabel={avisos ? `Abrir menu, ${avisos} avisos` : 'Abrir menu'} testID="menu-abrir" hitSlop={10} style={estilos.botaoMenu} onPress={() => { Keyboard.dismiss(); setMenuAberto(true) }}>
                {[0, 1, 2].map((risco) => <View key={risco} style={estilos.riscoDoMenu} />)}
                {avisos ? <View style={estilos.avisoDoMenu}><Text style={estilos.avisoDoMenuTexto}>{avisos > 99 ? '99+' : avisos}</Text></View> : null}
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Ir para o início" disabled={naInicio} onPress={() => router.replace('/')}>
              <Marca lugar="cabecalho" altura={36} variante={varianteDoFundo(tema.primaria)} />
            </Pressable>
            {voltar ? <View style={{ width: compacto ? 22 : 0 }} /> : null}
            {voltar ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Voltar"
                hitSlop={10}
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              >
                <Text style={estilos.voltar}>Voltar</Text>
              </Pressable>
            ) : null}
          </View>
          <View style={estilos.marcaLinha}>
            {usuario && naInicio ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Minha conta" testID="avatar-logado" onPress={() => router.push(`/usuarios/${usuario.id}`)}>
                <Avatar nome={usuario.nome} foto={usuario.foto} tamanho={32} />
              </Pressable>
            ) : null}
            {acao}
          </View>
        </View>
        {teclado ? null : <Text style={compacto ? estilos.tituloCompacto : [estilos.titulo, tituloMenor && { fontSize: 21 }]} numberOfLines={compacto ? 2 : undefined}>{titulo}</Text>}
        {subtitulo && !teclado && !compacto ? (
          <View style={estilos.subtituloLinha}>
            <Text style={[estilos.subtitulo, subtituloDiscreto && { fontSize: 13 }]}>{subtitulo}</Text>
            {seletor}
          </View>
        ) : null}
      </View>
      <View style={estilos.corpo}>
        {porCima ? null : lateral}
        {lateral && !porCima && filete ? <View style={estilos.faixaDoMenu} /> : null}
        <View style={estilos.conteudo}>
          {pendentes > 0 ? (
            <View style={[estilos.fixo, { gap: 6 }]}>
              <Faixa
                tom={erroDeEnvio ? 'erro' : 'alerta'}
                texto={erroDeEnvio
                  ? `Não foi possível enviar ${pendentes} alteração(ões): ${erroDeEnvio}`
                  : `Sem conexão com a nuvem: ${pendentes} alteração(ões) aguardando envio. Ficam guardadas neste aparelho.`}
              />
              <Botao rotulo="Enviar agora" variante="secundario" onPress={() => void enviarAgora()} />
              {erroDeEnvio ? <Botao rotulo="Descartar as alterações e atualizar" variante="perigo" onPress={() => void descartarPendencias()} /> : null}
            </View>
          ) : null}
          {fixo ? <View style={estilos.fixo}>{fixo}</View> : null}
          <RolagemDaTela.Provider value={rolagem}>
          <ScrollView ref={rolagem} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'on-drag' : 'none'} automaticallyAdjustKeyboardInsets contentContainerStyle={{ paddingBottom: teclado ? 380 : rodape ? 16 : insets.bottom + 32 }}>
            <View style={[estilos.miolo, larga && { maxWidth: 1280 }]}>{compacto && subtitulo ? <Text style={estilos.subtituloCompacto}>{subtitulo}</Text> : null}{children}</View>
          </ScrollView>
          </RolagemDaTela.Provider>
          {rodape && !teclado ? <View style={[estilos.rodape, { paddingBottom: insets.bottom + 8 }]}>{rodape}</View> : null}
        </View>
      </View>
      {porCima && menuAberto ? (
        <View style={estilos.camadaDoMenu} {...(arrasta ? puxarParaFechar.panHandlers : null)}>
          <Animated.View style={[estilos.veuDoMenu, { opacity: deslize }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar menu" style={{ flex: 1 }} onPress={fecharMenu} />
          </Animated.View>
          <Animated.View style={{ transform: [{ translateX: deslize.interpolate({ inputRange: [0, 1], outputRange: [-300, 0] }) }] }}>
            <GavetaDoMenu.Provider value={gaveta}>{lateral}</GavetaDoMenu.Provider>
          </Animated.View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  )
}

export function Botao({
  rotulo,
  onPress,
  variante = 'primario',
  desabilitado,
  testID,
  pequeno,
  umaLinha,
  ladoALado,
}: {
  /** Para dois botões iguais dividindo o rodapé: mesma altura, letra um pouco menor e o rótulo em uma linha. */
  ladoALado?: boolean
  /** Não quebra o rótulo: encolhe a letra se faltar largura. */
  umaLinha?: boolean
  rotulo: string
  onPress: () => void
  /** `suave`: só o contorno e o texto em cinza, sem fundo, para uma ação que existe mas não deve chamar atenção (ex.: desfazer). */
  variante?: 'primario' | 'secundario' | 'perigo' | 'fantasma' | 'suave'
  desabilitado?: boolean
  testID?: string
  /** Botão baixo, para linhas de ações em telas com listas. */
  pequeno?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      testID={testID}
      disabled={desabilitado}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.botao,
        pequeno && estilos.botaoPequeno,
        ladoALado && estilos.botaoLadoALado,
        variante === 'primario' && estilos.botaoPrimario,
        variante === 'secundario' && estilos.botaoSecundario,
        variante === 'perigo' && estilos.botaoPerigo,
        variante === 'fantasma' && estilos.botaoFantasma,
        variante === 'suave' && estilos.botaoSuave,
        pressed && !desabilitado && estilos.pressionado,
        desabilitado && estilos.desabilitado,
      ]}
    >
      <Text
        numberOfLines={umaLinha || ladoALado ? 1 : undefined}
        adjustsFontSizeToFit={umaLinha || ladoALado}
        style={[
          estilos.botaoTexto,
          (pequeno || ladoALado) && estilos.botaoTextoPequeno,
          variante === 'primario' && estilos.botaoTextoClaro,
          variante === 'suave' && estilos.botaoTextoSuave,
          variante === 'secundario' && estilos.botaoTextoPrimario,
          variante === 'perigo' && estilos.botaoTextoPerigo,
          variante === 'fantasma' && estilos.botaoTextoPrimario,
        ]}
      >
        {rotulo}
      </Text>
    </Pressable>
  )
}

export function Campo({
  rotulo,
  valor,
  onChange,
  erro,
  senha,
  multilinha,
  teclado,
  dica,
  testID,
  editavel = true,
  semMaiusculas,
  travarFoco,
  erroAoSair,
  compacto,
  celula,
  baixo,
  semRolar,
  aoSair,
  sufixo,
  selecionarAoFocar,
  acessorio,
  exemplo,
}: {
  /** Texto cinza dentro do campo vazio. */
  exemplo?: string
  rotulo: string
  valor: string
  onChange: (valor: string) => void
  erro?: string
  /** Enquanto verdadeiro, o campo recupera o foco se a pessoa tentar sair dele (Tab ou toque fora). */
  travarFoco?: boolean
  /** Aviso mostrado depois da primeira tentativa de sair com o campo ainda inválido. */
  erroAoSair?: string
  senha?: boolean
  multilinha?: boolean
  teclado?: KeyboardTypeOptions
  dica?: string
  testID?: string
  editavel?: boolean
  semMaiusculas?: boolean
  /** Uma linha só: rótulo à esquerda e campo estreito à direita. */
  compacto?: boolean
  /** Título e campo menores, para formulários com vários campos lado a lado. */
  baixo?: boolean
  /** Célula de tabela: só o campo, baixo, sem título, sufixo, dica nem erro. O título fica no cabeçalho da tabela. */
  celula?: boolean
  /** Ao tocar no campo, a tela fica parada (não rola até ele). */
  semRolar?: boolean
  /** Chamado quando a pessoa sai do campo. */
  aoSair?: () => void
  /** Texto cinza que aparece logo depois do que foi digitado, como ",00". Não é editável. */
  sufixo?: string
  /** Ao tocar no campo, seleciona o conteúdo, para o que for digitado substituir. */
  selecionarAoFocar?: boolean
  /** Botão dentro do campo, à direita, como o do calendário. */
  acessorio?: ReactNode
}) {
  const entrada = useRef<InstanciaCampo>(null)
  const caixa = useRef<ComponentRef<typeof View>>(null)
  const rolagem = useContext(RolagemDaTela)
  const [tentouSair, setTentouSair] = useState(false)
  const preso = Boolean(travarFoco)
  const campoDeTexto = (
    <TextInput
      ref={entrada}
      onFocus={() => {
        // No computador não há teclado na tela: mexer na rolagem só faz a página pular.
        // Campo de tabela também não rola: a tela fica parada, e a pessoa rola se precisar.
        if (Platform.OS === 'web' || celula || semRolar) return
        // Espera o teclado terminar de subir e leva o campo para perto do topo da área visível.
        setTimeout(() => {
          const interior = rolagem?.current?.getInnerViewRef()
          if (!interior || !caixa.current) return
          caixa.current.measureLayout(interior as never, (_x, y) => rolagem?.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }), () => undefined)
        }, 350)
      }}
      onBlur={() => {
        aoSair?.()
        if (!preso) return
        setTentouSair(true)
        setTimeout(() => entrada.current?.focus(), 0)
      }}
      accessibilityLabel={rotulo}
      testID={testID}
      value={valor}
      editable={editavel}
      onChangeText={onChange}
      secureTextEntry={senha}
      multiline={multilinha}
      keyboardType={teclado}
      autoCapitalize={senha || semMaiusculas ? 'none' : 'sentences'}
      autoCorrect={!senha && !semMaiusculas}
      placeholder={exemplo}
      placeholderTextColor={tema.apagado}
      selectTextOnFocus={selecionarAoFocar}
      style={[estilos.input, multilinha && estilos.multilinha, !editavel && estilos.somenteLeitura, compacto && estilos.inputCompacto, celula && estilos.inputCelula, baixo && estilos.inputBaixo, baixo && multilinha && estilos.multilinhaBaixa, sufixo !== undefined && compacto && { textAlign: 'left' }, Boolean(acessorio) && (celula ? estilos.inputComIconeNaCelula : estilos.inputComIcone), Boolean(acessorio) && compacto && estilos.inputCompactoComIcone]}
    />
  )
  const comAcessorio = acessorio ? (
    <View>
      {campoDeTexto}
      <View style={celula ? estilos.acessorioNaCelula : estilos.acessorio}>{acessorio}</View>
    </View>
  ) : campoDeTexto
  if (celula) return <View ref={caixa}>{comAcessorio}</View>
  return (
    <View ref={caixa} style={compacto ? estilos.campoCompacto : [estilos.campo, baixo && estilos.campoBaixo]}>
      <Text style={[estilos.rotulo, compacto && estilos.rotuloCompacto, baixo && estilos.rotuloBaixo]}>{rotulo}</Text>
      {sufixo === undefined ? (
        comAcessorio
      ) : (
        <View>
          {campoDeTexto}
          {valor ? (
            <View pointerEvents="none" style={[estilos.sufixoCaixa, baixo && estilos.sufixoCaixaBaixa]}>
              <Text style={[estilos.sufixoTexto, baixo && { fontSize: 15 }]}>
                <Text style={{ opacity: 0 }}>{valor}</Text>
                {sufixo}
              </Text>
            </View>
          ) : null}
        </View>
      )}
      {dica ? <Text style={estilos.dica}>{dica}</Text> : null}
      {erro || (preso && tentouSair && erroAoSair) ? <Text style={[estilos.erro, compacto && estilos.erroCompacto]}>{erro ?? erroAoSair}</Text> : null}
    </View>
  )
}

type PropsCampo = ComponentProps<typeof Campo>

/** Campo de data dd/mm/aaaa. Toda data do app usa este campo. */
export function CampoData({ valor, onChange, erro, dica, ...resto }: Omit<PropsCampo, 'teclado' | 'travarFoco' | 'erroAoSair' | 'multilinha' | 'senha' | 'acessorio'>) {
  const problema = erroAoSairDaData(valor)
  const [escolhendo, setEscolhendo] = useState(false)
  return (
    <>
      <Campo
        {...resto}
        valor={valor}
        onChange={(texto) => onChange(mascararData(texto))}
        erro={erro ?? erroDaDataDigitada(valor)}
        // Com o calendário aberto o campo não puxa o foco de volta, senão o teclado sobe por cima.
        travarFoco={Boolean(problema) && !escolhendo}
        erroAoSair={problema}
        dica={dica ?? 'dia/mês/ano, por exemplo 25/12/2026'}
        teclado="number-pad"
        acessorio={resto.editavel === false ? undefined : (
          <Pressable accessibilityRole="button" accessibilityLabel={`Abrir o calendário: ${resto.rotulo}`} hitSlop={6} onPress={() => setEscolhendo(true)} style={estilos.botaoDoAcessorio}>
            <IconeCalendario />
          </Pressable>
        )}
      />
      {escolhendo ? <Calendario titulo={resto.rotulo} valor={valor} aoEscolher={onChange} aoFechar={() => setEscolhendo(false)} /> : null}
    </>
  )
}

/** Campo numérico com duas casas, como área em m². Digita só números e os dois últimos viram decimais (0,00). */
export function CampoDecimal(props: Omit<PropsCampo, 'teclado' | 'multilinha' | 'senha'>) {
  return <CampoValor {...props} />
}

/**
 * Campo de quantidade: digita o número do jeito natural (3 fica 3; 3,5 fica 3,5) e, ao sair, completa para 0,00.
 * Guarda o número, e não o texto, para a mesma quantidade poder aparecer em dois campos ao mesmo tempo.
 */
function CampoNumeroLivre({ valor, onChange, ...resto }: Omit<PropsCampo, 'valor' | 'onChange' | 'teclado' | 'multilinha' | 'senha' | 'aoSair'> & { valor: number; onChange: (valor: number) => void }) {
  const [texto, setTexto] = useState(quantidadeParaTexto(valor))
  // Outro campo ou a tela mudou a quantidade: acompanha. O que a pessoa está digitando, como "3,", é respeitado.
  if (lerQuantidade(texto) !== valor) setTexto(quantidadeParaTexto(valor))
  return (
    <Campo
      {...resto}
      valor={texto}
      onChange={(digitado) => {
        const mascarado = mascararQuantidade(digitado)
        setTexto(mascarado)
        onChange(lerQuantidade(mascarado))
      }}
      aoSair={() => setTexto(quantidadeParaTexto(lerQuantidade(texto)))}
      sufixo={sufixoDaQuantidade(texto)}
      selecionarAoFocar
      teclado="decimal-pad"
    />
  )
}

/** Quantidade de itens: digita do jeito natural e, ao sair, completa para 0,00. */
export const CampoQuantidade = CampoNumeroLivre

/** Valor em reais do orçamento: digita do jeito natural (25 fica 25; 25,5 fica 25,50) e, ao sair, completa para 0,00. */
export const CampoReaisLivre = CampoNumeroLivre

/** Campo de valor em reais: digita só números e os dois últimos viram centavos. Todo valor em R$ usa este campo. */
export function CampoValor({ onChange, ...resto }: Omit<PropsCampo, 'teclado' | 'multilinha' | 'senha'>) {
  return <Campo {...resto} onChange={(texto) => onChange(mascararValor(texto))} teclado="number-pad" />
}

/** Campo de hora hh:mm. Toda hora do app usa este campo. */
export function CampoHora({ valor, onChange, erro, ...resto }: Omit<PropsCampo, 'teclado' | 'multilinha' | 'senha'>) {
  return (
    <Campo
      {...resto}
      valor={valor}
      onChange={(texto) => onChange(mascararHora(texto))}
      erro={erro ?? (valor.length === 5 ? erroDaHora(valor) : undefined)}
      teclado="number-pad"
    />
  )
}

export function Seletor({
  rotulo,
  valor,
  opcoes,
  onChange,
  erro,
  dica,
  permitirVazio,
  rotuloVazio,
  testID,
  editavel = true,
  compacto,
  mensagemVazia,
  comBusca,
  baixo,
}: {
  /** Título e caixa menores, como o `baixo` do Campo. */
  baixo?: boolean
  rotulo: string
  valor: string | null
  opcoes: { valor: string; rotulo: string }[]
  onChange: (valor: string | null) => void
  erro?: string
  dica?: string
  permitirVazio?: boolean
  /** Texto da opção de limpar a escolha e do campo vazio (padrão: Nenhum / Selecionar). */
  rotuloVazio?: string
  testID?: string
  editavel?: boolean
  /** Uma linha só: o nome pequeno à esquerda e a caixa baixa ao lado. */
  compacto?: boolean
  /** Texto mostrado dentro da caixa quando não há nenhuma opção para escolher. */
  mensagemVazia?: string
  /** Caixa de busca no alto da lista, para listas que crescem. */
  comBusca?: boolean
}) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')
  const semAcento = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
  const palavras = semAcento(busca).split(/\s+/).filter(Boolean)
  const visiveis = comBusca ? opcoes.filter((opcao) => palavras.every((palavra) => semAcento(opcao.rotulo).includes(palavra))) : opcoes
  const atual = opcoes.find((opcao) => opcao.valor === valor)?.rotulo ?? rotuloVazio ?? 'Selecionar'
  return (
    <View style={compacto ? estilos.seletorLinha : [estilos.campo, baixo && estilos.campoBaixo]}>
      <Text style={compacto ? estilos.rotuloSeletorCompacto : [estilos.rotulo, baixo && estilos.rotuloBaixo]}>{rotulo}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={rotulo}
        testID={testID}
        disabled={!editavel}
        onPress={() => { setBusca(''); setAberto(true) }}
        style={[estilos.input, estilos.seletor, compacto && estilos.seletorCaixaCompacta, baixo && estilos.inputBaixo, !editavel && estilos.somenteLeitura]}
      >
        <Text numberOfLines={baixo ? 1 : undefined} style={[estilos.seletorTexto, (compacto || baixo) && estilos.seletorTextoCompacto, !valor && estilos.placeholder]}>{atual}</Text>
      </Pressable>
      {dica && !compacto ? <Text style={estilos.dica}>{dica}</Text> : null}
      {erro && !compacto ? <Text style={estilos.erro}>{erro}</Text> : null}
      <Modal visible={aberto} transparent animationType="fade" onRequestClose={() => setAberto(false)}>
        <Pressable style={estilos.backdrop} onPress={() => setAberto(false)}>
          <Pressable style={estilos.modal} onPress={() => undefined}>
            <Text style={estilos.modalTitulo}>{rotulo}</Text>
            {comBusca ? <TextInput accessibilityLabel={`Buscar em ${rotulo}`} value={busca} onChangeText={setBusca} placeholder="Buscar…" placeholderTextColor={tema.apagado} style={[estilos.input, { marginBottom: 8 }]} /> : null}
            <ScrollView style={estilos.modalLista}>
              {permitirVazio ? (
                <Pressable
                  onPress={() => {
                    onChange(null)
                    setAberto(false)
                  }}
                  style={estilos.opcao}
                >
                  <Text style={estilos.opcaoTexto}>{rotuloVazio ?? 'Nenhum'}</Text>
                </Pressable>
              ) : null}
              {visiveis.map((opcao) => (
                <Pressable
                  key={opcao.valor}
                  accessibilityRole="button"
                  onPress={() => {
                    onChange(opcao.valor)
                    setAberto(false)
                  }}
                  style={[estilos.opcao, opcao.valor === valor && estilos.opcaoAtiva]}
                >
                  <Text style={estilos.opcaoTexto}>{opcao.rotulo}</Text>
                </Pressable>
              ))}
            </ScrollView>
            {comBusca && opcoes.length > 0 && visiveis.length === 0 ? <Text style={estilos.dica}>Nada encontrado.</Text> : null}
            {mensagemVazia && opcoes.length === 0 ? <Text style={estilos.dica}>{mensagemVazia}</Text> : null}
            <Botao rotulo="Fechar" variante="fantasma" onPress={() => setAberto(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  )
}

export function Interruptor({
  rotulo,
  valor,
  onChange,
  desabilitado,
  testID,
}: {
  rotulo: string
  valor: boolean
  onChange: (valor: boolean) => void
  desabilitado?: boolean
  testID?: string
}) {
  return (
    <View style={estilos.interruptor}>
      <Text style={estilos.interruptorTexto}>{rotulo}</Text>
      <InterruptorNativo
        accessibilityLabel={rotulo}
        testID={testID}
        value={valor}
        disabled={desabilitado}
        onValueChange={onChange}
        trackColor={{ false: tema.borda, true: tema.primaria }}
        thumbColor={tema.branco}
        activeThumbColor={tema.branco}
        activeTrackColor={tema.primaria}
      />
    </View>
  )
}

export function Faixa({ texto, tom = 'info' }: { texto: string; tom?: 'info' | 'alerta' | 'erro' }) {
  const caixa = useRef<ComponentRef<typeof View>>(null)
  const rolagem = useContext(RolagemDaTela)
  // Aviso de erro novo: leva a tela até ele, para a pessoa não ficar sem ver por que não funcionou.
  useEffect(() => {
    if (tom !== 'erro') return
    const espera = setTimeout(() => {
      const interior = rolagem?.current?.getInnerViewRef()
      if (!interior || !caixa.current) return
      caixa.current.measureLayout(interior as never, (_x, y) => rolagem?.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }), () => undefined)
    }, 50)
    return () => clearTimeout(espera)
  }, [texto, tom, rolagem])
  return (
    <View ref={caixa} style={[estilos.faixa, tom === 'alerta' && estilos.faixaAlerta, tom === 'erro' && estilos.faixaErro]}>
      <Text style={[estilos.faixaTexto, tom === 'alerta' && estilos.faixaTextoAlerta, tom === 'erro' && estilos.faixaTextoErro]}>{texto}</Text>
    </View>
  )
}

export function Cartao({
  titulo,
  detalhe,
  detalhe2,
  extra,
  onPress,
  testID,
  lado,
}: {
  titulo: string
  detalhe?: string
  /** Segunda linha de detalhe, limitada a duas linhas. */
  detalhe2?: string
  extra?: string
  onPress?: () => void
  testID?: string
  lado?: ReactNode
}) {
  const conteudo = (
    <View style={[estilos.cartao, lado ? estilos.cartaoComLado : null]}>
      {lado}
      <View style={estilos.cartaoTexto}>
        <View style={estilos.cartaoLinha}>
          <Text style={[estilos.cartaoTitulo, { flexShrink: 1 }]}>{titulo}</Text>
          {extra ? <Text style={estilos.cartaoExtra}>{extra} ›</Text> : null}
        </View>
        {detalhe ? <Text style={estilos.cartaoDetalhe}>{detalhe}</Text> : null}
        {detalhe2 ? <Text numberOfLines={2} style={estilos.cartaoDetalhe}>{detalhe2}</Text> : null}
      </View>
    </View>
  )
  if (!onPress) return conteudo
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={titulo} testID={testID} onPress={onPress}>
      {conteudo}
    </Pressable>
  )
}

export function Vazio({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <View style={estilos.vazio}>
      <Text style={estilos.vazioTitulo}>{titulo}</Text>
      <Text style={estilos.vazioTexto}>{texto}</Text>
    </View>
  )
}

export function Selo({ texto }: { texto: string }) {
  return (
    <View style={estilos.selo}>
      <Text style={estilos.seloTexto}>{texto}</Text>
    </View>
  )
}

export function Carregando() {
  return (
    <View style={[estilos.fundo, estilos.centro]}>
      <Text style={estilos.cartaoTitulo}>Carregando…</Text>
    </View>
  )
}

export function SemPermissao({ texto = 'Seu perfil não acessa esta tela.' }: { texto?: string }) {
  return (
    <Tela titulo="Sem permissão">
      <Faixa tom="alerta" texto={texto} />
    </Tela>
  )
}

const estilos = estilosDoTema(() => ({
  fundo: { flex: 1, backgroundColor: tema.fundo },
  centro: { alignItems: 'center', justifyContent: 'center' },
  barra: { backgroundColor: tema.primaria, paddingHorizontal: 20, paddingBottom: 12 },
  barraLinha: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  marcaLinha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  voltar: { ...tipografia.titulo, color: tema.sobrePrimaria, fontSize: 16 },
  tituloCompacto: { ...tipografia.titulo, color: tema.sobrePrimaria, fontSize: 20, marginTop: 2 },
  subtituloCompacto: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  titulo: { ...tipografia.titulo, color: tema.sobrePrimaria, fontSize: 24 },
  subtitulo: { ...tipografia.texto, color: tema.sobrePrimariaSuave, fontSize: 14, marginTop: 2 },
  subtituloLinha: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  corpo: { flex: 1, flexDirection: 'row' },
  // Nas telas em ficha, o menu lateral fica um pouco afastado do conteúdo.
  botaoMenu: { width: 30, height: 30, justifyContent: 'center', gap: 5, marginRight: 12 },
  riscoDoMenu: { width: 24, height: 3, borderRadius: 2, backgroundColor: tema.sobrePrimaria },
  avisoDoMenu: { position: 'absolute', top: -5, right: -4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: tema.perigo, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  avisoDoMenuTexto: { ...tipografia.titulo, color: tema.branco, fontSize: 10 },
  camadaDoMenu: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row', zIndex: 20 },
  veuDoMenu: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.45)' },
  faixaDoMenu: { width: 10, backgroundColor: '#EEEBE4', borderRightWidth: 1, borderRightColor: tema.fio },
  conteudo: { flex: 1 },
  fixo: { width: '100%', maxWidth: 880, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: tema.borda },
  rodape: { width: '100%', maxWidth: 880, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 8, gap: 8, borderTopWidth: 1, borderTopColor: tema.borda },
  miolo: { width: '100%', maxWidth: 880, alignSelf: 'center', padding: 16, gap: 12 },
  botao: { minHeight: 48, borderRadius: 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  botaoPequeno: { minHeight: 36, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 6 },
  botaoTextoPequeno: { fontSize: 14 },
  // Altura fixa: com o rótulo encolhendo para caber, a altura mínima sozinha deixava um botão mais alto que o outro.
  botaoLadoALado: { height: 48, paddingHorizontal: 6, paddingVertical: 0 },
  botaoPrimario: { backgroundColor: tema.primaria },
  botaoSecundario: { backgroundColor: tema.branco, borderWidth: 1.5, borderColor: tema.primaria },
  botaoPerigo: { backgroundColor: tema.perigoFundo, borderWidth: 1, borderColor: tema.perigoBorda },
  botaoFantasma: { backgroundColor: 'transparent' },
  botaoSuave: { backgroundColor: 'transparent', borderWidth: 1, borderColor: tema.apagado, minHeight: 28, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 2 },
  botaoTextoSuave: { color: tema.apagado, fontSize: 12 },
  botaoTexto: { ...tipografia.titulo, fontSize: 16 },
  botaoTextoClaro: { color: tema.sobrePrimaria },
  botaoTextoPrimario: { color: tema.primaria },
  botaoTextoPerigo: { color: tema.perigo },
  pressionado: { opacity: 0.82 },
  desabilitado: { opacity: 0.45 },
  sufixoCaixa: { position: 'absolute', left: 13, right: 13, top: 0, bottom: 0, justifyContent: 'center' },
  sufixoTexto: { fontSize: 16, color: tema.apagado },
  campo: { gap: 6 },
  campoCompacto: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10 },
  rotuloCompacto: { flex: 1 },
  campoBaixo: { gap: 2 },
  rotuloBaixo: { fontSize: 12 },
  sufixoCaixaBaixa: { left: 10, right: 10 },
  multilinhaBaixa: { minHeight: 64 },
  inputBaixo: { minHeight: 38, paddingVertical: 5, paddingHorizontal: 9, fontSize: 15 },
  inputCelula: { width: '100%', minHeight: 36, paddingVertical: 4, paddingHorizontal: 5, fontSize: 14, textAlign: 'right' },
  inputCompacto: { width: 96, minHeight: 40, paddingVertical: 6, textAlign: 'right' },
  erroCompacto: { width: '100%', textAlign: 'right' },
  rotulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  input: {
    backgroundColor: tema.branco,
    borderWidth: 1,
    borderColor: tema.borda,
    borderRadius: 4,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: tema.tinta,
  },
  multilinha: { minHeight: 96, textAlignVertical: 'top' },
  inputComIcone: { paddingRight: 40 },
  inputComIconeNaCelula: { paddingRight: 30 },
  inputCompactoComIcone: { width: 136 },
  acessorio: { position: 'absolute', right: 2, top: 0, bottom: 0, justifyContent: 'center' },
  acessorioNaCelula: { position: 'absolute', right: 0, top: 0, bottom: 0, justifyContent: 'center' },
  botaoDoAcessorio: { padding: 6 },
  somenteLeitura: { backgroundColor: tema.suave },
  seletor: { justifyContent: 'center' },
  seletorLinha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rotuloSeletorCompacto: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  seletorCaixaCompacta: { flex: 1, minHeight: 36, paddingVertical: 4 },
  seletorTextoCompacto: { fontSize: 14 },
  seletorTexto: { fontSize: 16, color: tema.tinta },
  placeholder: { color: tema.apagado },
  dica: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  erro: { ...tipografia.textoNegrito, color: tema.perigo, fontSize: 13 },
  interruptor: {
    backgroundColor: tema.branco,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: tema.borda,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  interruptorTexto: { ...tipografia.texto, flex: 1, color: tema.tinta, fontSize: 16 },
  faixa: { backgroundColor: tema.infoFundo, borderRadius: 12, padding: 12 },
  faixaAlerta: { backgroundColor: tema.alertaFundo },
  faixaErro: { backgroundColor: tema.perigoFundo },
  faixaTexto: { ...tipografia.texto, color: tema.info, fontSize: 14, lineHeight: 20 },
  faixaTextoAlerta: { color: tema.alerta },
  faixaTextoErro: { color: tema.perigo },
  cartao: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  cartaoComLado: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cartaoTexto: { flex: 1, gap: 2 },
  cartaoLinha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cartaoTitulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 17 },
  cartaoDetalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13, lineHeight: 18 },
  cartaoExtra: { ...tipografia.titulo, color: tema.primaria, fontSize: 13 },
  vazio: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, padding: 16, gap: 6 },
  vazioTitulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 16 },
  vazioTexto: { ...tipografia.texto, color: tema.apagado, fontSize: 14, lineHeight: 20 },
  selo: { alignSelf: 'flex-start', backgroundColor: tema.suave, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  seloTexto: { ...tipografia.titulo, color: tema.primaria, fontSize: 12 },
  backdrop: { flex: 1, backgroundColor: tema.velatura, justifyContent: 'flex-end' },
  modal: { backgroundColor: tema.fundo, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, gap: 8, maxHeight: '80%' },
  modalTitulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 18 },
  modalLista: { maxHeight: 420 },
  opcao: { paddingVertical: 14, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: tema.borda },
  opcaoAtiva: { backgroundColor: tema.suave },
  opcaoTexto: { ...tipografia.texto, color: tema.tinta, fontSize: 16 },
}))
