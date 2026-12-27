import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { Text } from '@/ui/texto'
import { tema, tipografia } from '@/ui/tema'

/** O quadro de uma obra na fila de aprovação. */
export function GrupoDaObra({ nome, empresa = [], children }: { nome: string; /** Linhas sob o nome: de qual empresa é a obra. */ empresa?: string[]; children: ReactNode }) {
  return (
    <View style={estilos.grupo}>
      <View style={estilos.cabecalho}>
        <Text style={estilos.obra}>{nome}</Text>
        {empresa.map((linha) => <Text key={linha} style={estilos.empresa}>{linha}</Text>)}
      </View>
      {children}
    </View>
  )
}

/** Uma linha da fila: caixa de marcar, o que é, o valor e, embaixo, os detalhes. */
export function ItemDaFila({ marcado, rotulo, titulo, detalhe, valor, aoMarcar, zebra, children }: {
  marcado: boolean
  /** Nome falado pelo leitor de tela na caixa de marcar. */
  rotulo: string
  titulo: string
  detalhe: string
  valor: string
  aoMarcar: () => void
  zebra: boolean
  children: ReactNode
}) {
  return (
    <View style={[estilos.item, zebra && estilos.zebra, marcado && estilos.marcado]}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: marcado }} accessibilityLabel={rotulo} onPress={aoMarcar} style={estilos.topo}>
        <View style={[estilos.caixa, marcado && estilos.caixaMarcada]}>{marcado ? <Text style={estilos.visto}>✓</Text> : null}</View>
        <View style={{ flex: 1 }}>
          <Text style={estilos.titulo}>{titulo}</Text>
          <Text style={estilos.detalhe}>{detalhe}</Text>
        </View>
        <Text style={estilos.valor}>{valor}</Text>
      </Pressable>
      <View style={estilos.corpo}>{children}</View>
    </View>
  )
}

/** "Ver os itens" e "Devolver", como links, para caber mais na tela. */
export function AcoesDaFila({ devolvendo, aoVer, aoDevolver }: { devolvendo: boolean; aoVer: () => void; aoDevolver: () => void }) {
  return (
    <View style={estilos.acoes}>
      <Pressable accessibilityRole="button" hitSlop={10} onPress={aoVer}><Text style={estilos.link}>Ver os itens</Text></Pressable>
      <Pressable accessibilityRole="button" hitSlop={10} onPress={aoDevolver}><Text style={[estilos.link, { color: tema.perigo }]}>{devolvendo ? 'Cancelar' : 'Devolver'}</Text></Pressable>
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  grupo: { backgroundColor: tema.branco, borderRadius: 10, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  cabecalho: { backgroundColor: tema.douradoFundo, borderLeftWidth: 5, borderLeftColor: tema.dourado, paddingHorizontal: 10, paddingVertical: 7 },
  obra: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  empresa: { ...tipografia.texto, color: tema.douradoTexto, fontSize: 11, lineHeight: 15 },
  item: { borderTopWidth: 1, borderTopColor: tema.fio, borderLeftWidth: 3, borderLeftColor: 'transparent', paddingLeft: 7, paddingRight: 10, paddingVertical: 8, gap: 4 },
  zebra: { backgroundColor: tema.papel },
  marcado: { borderLeftColor: tema.primaria },
  topo: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  corpo: { marginLeft: 30, gap: 4 },
  caixa: { width: 22, height: 22, borderRadius: 4, borderWidth: 2, borderColor: tema.primaria, alignItems: 'center', justifyContent: 'center', backgroundColor: tema.branco },
  caixaMarcada: { backgroundColor: tema.primaria },
  visto: { color: tema.sobrePrimaria, fontSize: 14, lineHeight: 16 },
  titulo: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 11, lineHeight: 16 },
  valor: { ...tipografia.titulo, color: tema.tinta, fontSize: 14 },
  acoes: { flexDirection: 'row', gap: 18, paddingTop: 4 },
  link: { ...tipografia.titulo, color: tema.tinta, fontSize: 12, textDecorationLine: 'underline' },
}))
