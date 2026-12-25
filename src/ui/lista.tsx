import { estilosDoTema } from '@/ui/estilosDoTema'
import { semGritar } from '@/domain/nomes'
import { ritmoDaObra, type RitmoDaObra } from '@/domain/andamento'
import type { ReactNode } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import type { StatusEmpreendimento } from '@/domain/tipos'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

export type Tom = 'info' | 'bom' | 'ruim' | 'atencao' | 'neutro' | 'lilas'

const TONS: Record<Tom, { texto: string; fundo: string }> = {
  info: { texto: tema.info, fundo: tema.infoFundo },
  bom: { texto: tema.sucesso, fundo: tema.sucessoFundo },
  ruim: { texto: tema.perigo, fundo: tema.perigoFundo },
  atencao: { texto: tema.alerta, fundo: tema.alertaFundo },
  neutro: { texto: tema.tinta, fundo: tema.suave },
  lilas: { texto: tema.lilas, fundo: tema.lilasFundo },
}

export const STATUS_DA_OBRA: Record<StatusEmpreendimento, { nome: string; tom: Tom }> = {
  'EM PLANEJAMENTO': { nome: 'Planejamento', tom: 'info' },
  'EM EXECUÇÃO': { nome: 'Execução', tom: 'bom' },
  PARALISADA: { nome: 'Paralisada', tom: 'ruim' },
  'OBRA CONCLUÍDA': { nome: 'Concluída', tom: 'atencao' },
  'EMPREENDIMENTO FINALIZADO': { nome: 'Finalizada', tom: 'neutro' },
}

export function Etiqueta({ texto, tom = 'neutro' }: { texto: string; tom?: Tom }) {
  return (
    <View style={[estilos.etiqueta, { backgroundColor: TONS[tom].fundo }]}>
      <Text numberOfLines={1} style={[estilos.etiquetaTexto, { color: TONS[tom].texto }]}>{texto}</Text>
    </View>
  )
}

/** Filtros pequenos numa linha que desliza para o lado. */
export function Filtros({ opcoes, valor, onChange }: {
  opcoes: { valor: string; nome: string; quantidade?: number }[]
  valor: string
  onChange: (valor: string) => void
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={estilos.filtros}>
      {opcoes.map((opcao) => {
        const marcado = opcao.valor === valor
        return (
          <Pressable
            key={opcao.valor}
            accessibilityRole="button"
            accessibilityState={{ selected: marcado }}
            accessibilityLabel={[opcao.nome, opcao.quantidade].filter((parte) => parte !== undefined).join(', ')}
            onPress={() => onChange(opcao.valor)}
            hitSlop={{ top: 6, bottom: 6 }}
            style={[estilos.filtro, marcado && estilos.filtroMarcado]}
          >
            <Text style={[estilos.filtroTexto, marcado && { color: tema.sobrePrimaria }]}>{[opcao.nome, opcao.quantidade].filter((parte) => parte !== undefined).join(' ')}</Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

/** Bloco branco que reúne linhas separadas por um fio. */
export function Lista({ children }: { children: ReactNode }) {
  return <View style={estilos.lista}>{children}</View>
}

export function Linha({ titulo, detalhe, direita, primeira, onPress, fundo }: {
  /** Cor de fundo da linha, para chamar a atenção (conta perto do vencimento, vencida). */
  fundo?: string
  titulo: string
  detalhe?: string
  direita?: ReactNode
  primeira?: boolean
  onPress?: () => void
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={titulo}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [estilos.linha, !primeira && estilos.separador, fundo ? { backgroundColor: fundo } : null, pressed && { opacity: 0.7 }]}
    >
      <View style={{ flex: 1 }}>
        <Text style={estilos.linhaTitulo} numberOfLines={2}>{titulo}</Text>
        {detalhe ? <Text style={estilos.detalhe}>{detalhe}</Text> : null}
      </View>
      {direita}
      {onPress ? <Text style={estilos.seta}>›</Text> : null}
    </Pressable>
  )
}

/** Calculada na hora, porque a cor de "em dia" acompanha o tema. O amarelo de atenção é de situação e não muda. */
function corDoRitmo(ritmo: RitmoDaObra): string {
  if (ritmo === 'concluida') return tema.sucesso
  if (ritmo === 'atrasada') return tema.perigo
  return ritmo === 'atencao' ? '#B9985A' : tema.primaria
}

export function Barra({ valor, ritmo = 'em_dia' }: { valor: number; ritmo?: RitmoDaObra }) {
  return (
    <View style={estilos.trilho}>
      <View style={[estilos.preenchido, { width: `${Math.min(100, Math.max(0, valor))}%`, backgroundColor: corDoRitmo(ritmo) }]} />
    </View>
  )
}

export function CartaoObra({ nome, status, local, executado, previsto = null, rodape, avisos, concluida, onPress, testID }: {
  nome: string
  status: StatusEmpreendimento
  local: string
  /** Percentual executado. Nulo quando não há lançamento. */
  executado: number | null
  /** O que o cronograma previa até hoje; decide a cor da barra. */
  previsto?: number | null
  rodape?: string
  avisos?: { texto: string; tom: Tom }[]
  /** Filete cinza, para diferenciar das obras em andamento. */
  concluida?: boolean
  onPress: () => void
  testID?: string
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${nome}, ${STATUS_DA_OBRA[status].nome}`}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [estilos.cartao, pressed && { opacity: 0.7 }]}
    >
      {/* O nome tem a faixa só para ele: aparece inteiro e separa uma obra da outra. */}
      <View style={[estilos.faixaDoNome, concluida && estilos.faixaDeConcluida]}>
        <Text style={estilos.nome}>{semGritar(nome)}</Text>
      </View>
      <View style={estilos.corpo}>
        <View style={estilos.linhaDoCartao}>
          <Etiqueta texto={STATUS_DA_OBRA[status].nome} tom={STATUS_DA_OBRA[status].tom} />
          {local ? <Text style={estilos.detalhe}>{local}</Text> : null}
        </View>
        {executado === null ? null : (
          <View style={estilos.cabeca}>
            <View style={{ flex: 1 }}><Barra valor={executado} ritmo={ritmoDaObra(executado, previsto)} /></View>
            <Text style={estilos.linhaTitulo}>{executado.toFixed(2).replace('.', ',')}%</Text>
          </View>
        )}
        {rodape || avisos?.length ? (
          <View style={estilos.linhaDoCartao}>
            {rodape ? <Text style={estilos.detalhe}>{rodape}</Text> : null}
            {avisos?.map((aviso) => <Etiqueta key={aviso.texto} texto={aviso.texto} tom={aviso.tom} />)}
          </View>
        ) : null}
      </View>
    </Pressable>
  )
}

const estilos = estilosDoTema(() => ({
  etiqueta: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start', flexShrink: 0 },
  etiquetaTexto: { ...tipografia.titulo, fontSize: 12 },
  filtros: { gap: 8 },
  filtro: { height: 34, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, borderColor: tema.borda, backgroundColor: tema.branco },
  filtroMarcado: { backgroundColor: tema.primaria, borderColor: tema.primaria },
  filtroTexto: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  lista: { backgroundColor: tema.branco, borderRadius: 14, borderWidth: 1, borderColor: tema.borda, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, minHeight: 52 },
  separador: { borderTopWidth: 1, borderTopColor: tema.borda },
  linhaTitulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  seta: { color: tema.apagado, fontSize: 20 },
  trilho: { height: 8, borderRadius: 4, backgroundColor: tema.suave },
  preenchido: { height: 8, borderRadius: 4, backgroundColor: tema.primaria },
  cartao: { backgroundColor: tema.branco, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  faixaDoNome: { backgroundColor: tema.douradoFundo, borderLeftWidth: 5, borderLeftColor: tema.dourado, paddingHorizontal: 10, paddingVertical: 6 },
  faixaDeConcluida: { backgroundColor: tema.papel, borderLeftColor: tema.fio },
  corpo: { paddingHorizontal: 15, paddingVertical: 7, gap: 6 },
  linhaDoCartao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 15 },
  avisos: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
}))
