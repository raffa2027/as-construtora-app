import { estilosDoTema } from '@/ui/estilosDoTema'
import { folgaDoTopo } from '@/ui/folgaDoTopo'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useFocusEffect, usePathname } from 'expo-router'
import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import type { IconeMenu, ItemMenu } from '@/domain/menu'
import { GavetaDoMenu, LARGURA_DO_MENU_FIXO } from '@/ui/gavetaDoMenu'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

const CHAVE = 'as-obras.menu-recolhido.v1'
const CHAVE_GRUPOS = 'as-obras.menu-grupos.v1'

/** Desenhos em traço, numa grade de 24 por 24. */
const TRACOS: Record<IconeMenu | 'menu' | 'recolher' | 'abrir', string> = {
  inicio: 'M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5',
  alertas: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  conversas: 'M4 4h16v12H9l-5 4z',
  configuracoes: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  usuarios: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M17 14.3c2.4.7 4 2.9 4 5.7',
  perfis: 'M12 3l8 3v6c0 4.5-3.4 7.8-8 9-4.6-1.2-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5',
  obras: 'M4 21V5l8-2v18M12 9h8v12M2 21h20M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2',
  'documentos-empresa': 'M3 8h18v12H3zM8 8V5h8v3M3 13h18',
  'documentos-obras': 'M3 6h6l2 2h10v11H3zM7 13h10M7 16h6',
  'dados-obra': 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  'documentos-obra': 'M3 6h6l2 2h10v11H3zM7 13h10M7 16h6',
  cronograma: 'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5M8 14h4M11 17h5',
  'modelo-etapas': 'M5 4h14v4H5zM5 10h14v4H5zM5 16h14v4H5zM8 6h.01M8 12h.01M8 18h.01',
  sinapi: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14',
  aprovacoes: 'M6 3h12v18H6zM9 12l2 2 4-4',
  'aprovacoes-pedidos': 'M3 4h2l2.5 11h11L21 7H6M10 11l2 2 4-4',
  materiais: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8',
  atividades: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  diario: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM9 4v16M12 9h4M12 13h4',
  'pos-obra': 'M14 6l4 4-9 9H5v-4zM12 8l4 4M5 21h14',
  orcamento: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01',
  compras: 'M3 4h2l2.5 11h11L21 7H6M9 20h.01M17 20h.01',
  notas: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  pagamentos: 'M3 7h18v10H3zM3 11h18M7 15h3',
  'documentos-vendas': 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  empresas: 'M4 21V7l8-4 8 4v14M9 21v-5h6v5M8 10h.01M12 10h.01M16 10h.01M8 14h.01M16 14h.01',
  'config-vendas': 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  vendas: 'M3 11l9-8 9 8v10H3zM9 21v-6h6v6M8 11h.01',
  'equipe-tecnica': 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 11a2.5 2.5 0 100-5M21 19c0-2-1.5-3.5-4-4',
  'contas-a-pagar': 'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM8 8h8M8 12h8',
  'contas-a-receber': 'M12 3v12M7 10l5 5 5-5M5 20h14',
  fluxo: 'M4 8h13l-3-3M20 16H7l3 3',
  resultado: 'M5 20V10M12 20V4M19 20v-7',
  'tipos-material': 'M4 4h7l9 9-7 7-9-9zM8 8h.01',
  'materiais-por-tipo': 'M4 6h16M4 12h11M4 18h7',
  custo: 'M11 4a8 8 0 1 0 9 9h-9zM14 3a7 7 0 0 1 7 7h-7z',
  'despesas-empresa': 'M3 7h18v10H3zM3 11h18M16 15h2',
  'categorias-despesa': 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM17 13v7M13.5 16.5h7',
  'condicoes-pagamento': 'M3 6h18v12H3zM3 10h18M7 14h4M15 14h2',
  'contas-recorrentes': 'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
  estoque: 'M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',
  comparativo: 'M4 20h16M7 20v-8M12 20V5M17 20v-5',
  maodeobra: 'M4 20l8-8M12 12l-2-2 3-3 4 4-3 3zM14 6l3-3 4 4-3 3',
  empreitadas: 'M6 3h12v18H6zM9 8h6M9 12h6M9 17c1-2 2-2 3 0s2 0 3-1',
  valores: 'M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 9v.01M18 15v.01',
  parceiros: 'M4 5h16v14H4zM9 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 16c.5-1.7 1.6-2.5 3-2.5s2.5.8 3 2.5M14 10h4M14 14h4',
  equipes: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 2.7-5 6-5s6 2 6 5M17 10a2.5 2.5 0 1 0 0-5M18 14c2 .5 3 2.2 3 5',
  menu: 'M4 7h16M4 12h16M4 17h16',
  recolher: 'M15 5l-7 7 7 7',
  abrir: 'M9 5l7 7-7 7',
}

export function Icone({ nome, cor, traco = 1.8 }: { nome: keyof typeof TRACOS; cor: string; traco?: number }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path d={TRACOS[nome]} stroke={cor} strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}

/** No menu estreito do celular só cabem uns 10 caracteres: os nomes compridos usam a forma curta. */
const NOME_CURTO_DO_GRUPO: Record<string, string> = { 'Compras e estoque': 'Compras', 'Mão de obra': 'Mão obra', 'Administração': 'Admin.', 'Aprovações': 'Aprovar' }

function TituloDoGrupo({ nome, aberto, recolhido, onPress }: { nome: string; aberto: boolean; recolhido: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${nome}, ${aberto ? 'recolher' : 'abrir'}`}
      accessibilityState={{ expanded: aberto }}
      testID={`menu-grupo-${nome}`}
      onPress={onPress}
      style={[estilos.grupo, recolhido && estilos.grupoRecolhido]}
    >
      {recolhido ? (
        <>
          <Text style={[estilos.grupoTexto, estilos.grupoTextoCurto]} numberOfLines={1}>{NOME_CURTO_DO_GRUPO[nome] ?? nome}</Text>
          <Text style={estilos.grupoSeta}>{aberto ? '▾' : '▸'}</Text>
        </>
      ) : (
        <Text style={estilos.grupoTexto} numberOfLines={1}>{`${aberto ? '▾' : '▸'} ${nome}`}</Text>
      )}
    </Pressable>
  )
}

/** O número sobre um item do menu. */
function contagemDoItem(item: ItemMenu, avisos: number, conversas: number): number {
  return item.contagem ?? (item.id === 'alertas' ? avisos : item.id === 'conversas' ? conversas : 0)
}

/** No celular estes três ficam na barra de baixo, e não se repetem no menu. */
const NA_BARRA_DE_BAIXO: IconeMenu[] = ['inicio', 'alertas', 'conversas']

/** A soma do que o menu avisa, para mostrar no botão Menu quando ele está fechado. */
export function avisosDoMenu({ itens, avisos = 0, conversas = 0 }: { itens: ItemMenu[]; avisos?: number; conversas?: number }): number {
  return itens.filter((item) => !NA_BARRA_DE_BAIXO.includes(item.id)).reduce((total, item) => total + contagemDoItem(item, avisos, conversas), 0)
}

export function MenuLateral({ itens: todos, ativo, avisos = 0, conversas = 0, onAbrir }: {
  itens: ItemMenu[]
  ativo?: IconeMenu
  /** Quantidade mostrada sobre o item Alertas. */
  avisos?: number
  /** Mensagens novas, mostradas sobre o item Conversas. */
  conversas?: number
  onAbrir: (item: ItemMenu) => void
}) {
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const largo = width >= LARGURA_DO_MENU_FIXO
  const gaveta = useContext(GavetaDoMenu)
  const itens = gaveta ? todos.filter((item) => !NA_BARRA_DE_BAIXO.includes(item.id)) : todos
  const [escolha, setEscolha] = useState<boolean | null>(null)
  useEffect(() => {
    void AsyncStorage.getItem(CHAVE).then((valor) => {
      if (valor !== null) setEscolha(valor === 'sim')
    })
  }, [])
  // Sem escolha da pessoa, o celular começa recolhido para sobrar espaço para as obras.
  const recolhido = gaveta ? false : escolha ?? !largo

  // No celular, quem volta para a tela encontra o menu aberto. Não grava: a tela aberta por um item continua recolhida.
  const jaEsteveNaTela = useRef(false)
  useFocusEffect(useCallback(() => {
    if (jaEsteveNaTela.current && !largo) setEscolha(false)
    jaEsteveNaTela.current = true
  }, [largo]))

  // Grupos: o da tela em que a pessoa está começa aberto; o que ela abrir ou fechar fica lembrado. O menu da obra e o inicial lembram à parte.
  const caminho = usePathname()
  const escopo = itens.some((item) => item.id === 'dados-obra') ? 'obra' : 'inicio'
  const [abertos, setAbertos] = useState<Record<string, boolean>>({})
  useEffect(() => {
    void AsyncStorage.getItem(`${CHAVE_GRUPOS}.${escopo}`).then((valor) => {
      if (valor) setAbertos(JSON.parse(valor) as Record<string, boolean>)
    })
  }, [escopo])
  const daRota = itens
    .filter((item) => (item.rota === '/' ? caminho === '/' : caminho === item.rota || caminho.startsWith(`${item.rota}/`)))
    .sort((a, b) => b.rota.length - a.rota.length)[0]
  // Na tela da própria obra (que não é de nenhum grupo), abre o primeiro grupo para o menu não ficar só com títulos.
  const grupoAtivo = (ativo ? itens.find((item) => item.id === ativo) : daRota)?.grupo ?? (escopo === 'obra' ? itens.find((item) => item.grupo)?.grupo : undefined)
  const aberto = (grupo: string) => abertos[grupo] ?? grupo === grupoAtivo
  function alternarGrupo(grupo: string) {
    const novo = { ...abertos, [grupo]: !aberto(grupo) }
    setAbertos(novo)
    void AsyncStorage.setItem(`${CHAVE_GRUPOS}.${escopo}`, JSON.stringify(novo))
  }

  /** No celular, escolher um item recolhe o menu: a tela de destino abre com mais espaço. No computador ele fica como está. */
  function abrirItem(item: ItemMenu) {
    if (gaveta) gaveta.fechar()
    onAbrir(item)
  }

  function alternar() {
    setEscolha(!recolhido)
    void AsyncStorage.setItem(CHAVE, !recolhido ? 'sim' : 'nao')
  }

  return (
    <View style={[estilos.menu, gaveta ? { flex: 1, width: Math.min(300, width - 64) } : { width: recolhido ? 76 : largo ? 240 : 168 }, { paddingBottom: insets.bottom + 4 }]}>
      {gaveta ? (
        <View style={[estilos.cabecalho, { paddingTop: insets.top + 14 + folgaDoTopo }]}>
          <View style={{ flex: 1 }}>
            <Text style={estilos.cabecalhoTitulo} numberOfLines={1}>{gaveta.titulo}</Text>
            {gaveta.subtitulo ? <Text style={estilos.cabecalhoDetalhe} numberOfLines={1}>{gaveta.subtitulo}</Text> : null}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Fechar menu" testID="menu-fechar" hitSlop={12} onPress={gaveta.fechar}>
            <Text style={estilos.cabecalhoFechar}>✕</Text>
          </Pressable>
        </View>
      ) : null}
      <ScrollView>
        {itens.map((item, indice) => {
          const cabecalho = item.grupo && item.grupo !== itens[indice - 1]?.grupo ? item.grupo : null
          if (item.grupo && !aberto(item.grupo)) {
            return cabecalho ? <TituloDoGrupo key={`grupo-${cabecalho}`} nome={cabecalho} aberto={false} recolhido={recolhido} onPress={() => alternarGrupo(cabecalho)} /> : null
          }
          // O Início é sempre o mesmo: casinha e letra pretas, um pouco mais fortes, sem o fundo preto de item marcado.
          const inicio = item.id === 'inicio'
          // Conversas, solto no alto, também não ganha o fundo preto.
          const marcado = item.id === ativo && !inicio && item.id !== 'conversas'
          const cor = marcado ? tema.sobrePrimaria : inicio ? tema.primaria : '#3D3D3D'
          const contagem = contagemDoItem(item, avisos, conversas)
          return (
            <View key={item.id}>
            {cabecalho ? <TituloDoGrupo nome={cabecalho} aberto recolhido={recolhido} onPress={() => alternarGrupo(cabecalho)} /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={contagem ? `${item.titulo}, ${contagem}` : item.titulo}
              testID={`menu-${item.id}`}
              onPress={() => abrirItem(item)}
              style={({ pressed }) => [estilos.item, recolhido && estilos.itemRecolhido, marcado && estilos.itemAtivo, pressed && estilos.apertado]}
            >
              <View>
                <Icone nome={item.id} cor={cor} traco={inicio ? 2 : 1.8} />
                {contagem ? (
                  <View style={estilos.contagem}>
                    <Text style={estilos.contagemTexto}>{contagem > 99 ? '99+' : contagem}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[recolhido ? estilos.curto : estilos.titulo, { color: cor }, inicio && { ...tipografia.titulo, fontSize: recolhido ? 11 : 15 }]} numberOfLines={2}>
                {recolhido ? item.curto : item.titulo}
              </Text>
            </Pressable>
            </View>
          )
        })}
      </ScrollView>
      {gaveta ? (gaveta.onSair ? (
        <Pressable accessibilityRole="button" testID="menu-sair" onPress={gaveta.onSair} style={[estilos.item, estilos.rodape]}>
          <Text style={estilos.titulo}>Sair</Text>
        </Pressable>
      ) : null) : <Pressable
        accessibilityRole="button"
        accessibilityLabel={recolhido ? 'Abrir menu' : 'Recolher menu'}
        testID="menu-recolher"
        onPress={alternar}
        style={[estilos.item, recolhido && estilos.itemRecolhido, estilos.rodape]}
      >
        <Icone nome={recolhido ? 'abrir' : 'recolher'} cor={tema.primaria} />
        <Text style={recolhido ? estilos.curto : estilos.titulo}>{recolhido ? 'Abrir' : 'Recolher menu'}</Text>
      </Pressable>}
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  menu: { backgroundColor: tema.branco, borderRightWidth: 1, borderRightColor: tema.borda },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, paddingVertical: 8 },
  itemRecolhido: { flexDirection: 'column', justifyContent: 'center', gap: 3, paddingHorizontal: 2, minHeight: 58 },
  itemAtivo: { backgroundColor: tema.primaria },
  apertado: { opacity: 0.7 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14, flex: 1 },
  curto: { ...tipografia.texto, color: tema.tinta, fontSize: 10, textAlign: 'center' },
  grupo: { paddingHorizontal: 12, paddingVertical: 4, backgroundColor: tema.fundo, borderTopWidth: 1, borderTopColor: tema.borda, minHeight: 26, justifyContent: 'center' },
  grupoRecolhido: { paddingHorizontal: 2, paddingVertical: 4, alignItems: 'center', minHeight: 30 },
  grupoTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.1 },
  grupoTextoCurto: { fontSize: 10, letterSpacing: 0, textAlign: 'center' },
  grupoSeta: { ...tipografia.titulo, color: tema.tinta, fontSize: 11, lineHeight: 12 },
  rodape: { borderTopWidth: 1, borderTopColor: tema.borda },
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: tema.primaria, paddingHorizontal: 14, paddingBottom: 12, borderBottomWidth: 4, borderBottomColor: tema.dourado },
  cabecalhoTitulo: { ...tipografia.titulo, color: tema.sobrePrimaria, fontSize: 17 },
  cabecalhoDetalhe: { ...tipografia.texto, color: tema.sobrePrimaria, fontSize: 13, opacity: 0.75 },
  cabecalhoFechar: { color: tema.sobrePrimaria, fontSize: 22 },
  contagem: { position: 'absolute', top: -6, right: -10, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: tema.perigo, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  contagemTexto: { ...tipografia.titulo, color: tema.branco, fontSize: 10 },
}))
