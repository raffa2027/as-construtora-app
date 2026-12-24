import { useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { semAcento } from '@/domain/estrutura'
import { Text, TextInput } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

export type OpcaoEmNivel = { valor: string; rotulo: string }
export type GrupoDeOpcoes = { id: string; nome: string; opcoes: OpcaoEmNivel[] }

/** Lista de escolha em dois passos: toca na categoria e depois na subcategoria. A busca procura em tudo. */
export function SeletorEmNiveis({ rotulo, valor, soltas, grupos, onChange, erro, dica }: {
  rotulo: string
  valor: string | null
  /** Opções sem categoria, mostradas no alto. */
  soltas: OpcaoEmNivel[]
  grupos: GrupoDeOpcoes[]
  onChange: (valor: string) => void
  erro?: string
  dica?: string
}) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')
  const [grupoId, setGrupoId] = useState<string | null>(null)
  const grupo = grupos.find((item) => item.id === grupoId)
  const todas = [...soltas, ...grupos.flatMap((item) => item.opcoes.map((opcao) => ({ valor: opcao.valor, rotulo: `${item.nome} · ${opcao.rotulo}` })))]
  const atual = todas.find((opcao) => opcao.valor === valor)?.rotulo
  const palavras = semAcento(busca).split(/\s+/).filter(Boolean)
  const achadas = palavras.length ? todas.filter((opcao) => palavras.every((palavra) => semAcento(opcao.rotulo).includes(palavra))) : null

  function escolher(escolhido: string) {
    onChange(escolhido)
    setAberto(false)
  }

  const linha = (chave: string, texto: string, onPress: () => void, abre?: boolean) => (
    <Pressable key={chave} accessibilityRole="button" onPress={onPress} style={({ pressed }) => [estilos.opcao, pressed && { opacity: 0.6 }]}>
      <Text style={[estilos.opcaoTexto, chave === valor && estilos.marcada]}>{texto}</Text>
      {abre ? <Text style={estilos.seta}>›</Text> : null}
    </Pressable>
  )

  return (
    <View style={estilos.campo}>
      <Text style={estilos.rotulo}>{rotulo}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={rotulo}
        onPress={() => { setBusca(''); setGrupoId(null); setAberto(true) }}
        style={estilos.caixa}
      >
        <Text style={[estilos.valor, !atual && { color: tema.apagado }]}>{atual ?? 'Selecionar'}</Text>
      </Pressable>
      {dica ? <Text style={estilos.dica}>{dica}</Text> : null}
      {erro ? <Text style={estilos.erro}>{erro}</Text> : null}
      <Modal visible={aberto} transparent animationType="fade" onRequestClose={() => setAberto(false)}>
        <Pressable style={estilos.veu} onPress={() => setAberto(false)}>
          <Pressable style={estilos.janela} onPress={() => undefined}>
            <Text style={estilos.titulo}>{grupo && !achadas ? grupo.nome : rotulo}</Text>
            <TextInput accessibilityLabel={`Buscar em ${rotulo}`} value={busca} onChangeText={setBusca} placeholder="Buscar…" placeholderTextColor={tema.apagado} style={[estilos.caixa, estilos.valor]} />
            <ScrollView style={estilos.lista} keyboardShouldPersistTaps="handled">
              {achadas ? (
                <>
                  {achadas.map((opcao) => linha(opcao.valor, opcao.rotulo, () => escolher(opcao.valor)))}
                  {achadas.length === 0 ? <Text style={estilos.dica}>Nada encontrado.</Text> : null}
                </>
              ) : grupo ? (
                <>
                  <Pressable accessibilityRole="button" onPress={() => setGrupoId(null)} style={estilos.opcao}>
                    <Text style={estilos.voltar}>‹ Categorias</Text>
                  </Pressable>
                  {grupo.opcoes.map((opcao) => linha(opcao.valor, opcao.rotulo, () => escolher(opcao.valor)))}
                </>
              ) : (
                <>
                  {soltas.map((opcao) => linha(opcao.valor, opcao.rotulo, () => escolher(opcao.valor)))}
                  {grupos.length && soltas.length ? <Text style={estilos.divisor}>Categorias</Text> : null}
                  {grupos.map((item) => linha(item.id, item.nome, () => setGrupoId(item.id), true))}
                </>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  )
}

const estilos = StyleSheet.create({
  campo: { gap: 6 },
  rotulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  caixa: { backgroundColor: tema.branco, borderWidth: 1, borderColor: tema.borda, borderRadius: 4, minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, justifyContent: 'center' },
  valor: { ...tipografia.texto, color: tema.tinta, fontSize: 16 },
  dica: { ...tipografia.texto, color: tema.apagado, fontSize: 13 },
  erro: { ...tipografia.textoNegrito, color: tema.perigo, fontSize: 13 },
  veu: { flex: 1, backgroundColor: tema.velatura, justifyContent: 'flex-end' },
  janela: { backgroundColor: tema.fundo, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, gap: 8, maxHeight: '80%', cursor: 'auto' },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 18 },
  lista: { maxHeight: 420 },
  opcao: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: tema.borda },
  opcaoTexto: { ...tipografia.texto, flex: 1, color: tema.tinta, fontSize: 16 },
  marcada: { ...tipografia.titulo },
  seta: { color: tema.douradoTexto, fontSize: 18 },
  voltar: { ...tipografia.titulo, color: tema.douradoTexto, fontSize: 15 },
  divisor: { ...tipografia.texto, color: tema.apagado, fontSize: 11, letterSpacing: 0.9, textTransform: 'uppercase', paddingTop: 14, paddingBottom: 4 },
})
