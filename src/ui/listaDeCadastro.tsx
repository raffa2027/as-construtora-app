import { estilosDoTema } from '@/ui/estilosDoTema'
import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

export type LinhaDeCadastro = { chave: string; nome: string; detalhe?: string; selo?: string; antes?: ReactNode; acao?: string; aoEditar?: () => void; testID?: string }

/** A lista dos cadastros simples (funções, materiais, atividades): uma linha por item, com "Editar" para quem pode. */
export function ListaDeCadastro({ linhas }: { linhas: LinhaDeCadastro[] }) {
  return (
    <View style={estilos.lista}>
      {linhas.map((linha, indice) => (
        <Pressable
          key={linha.chave} accessibilityRole={linha.aoEditar ? 'button' : undefined} disabled={!linha.aoEditar} onPress={linha.aoEditar}
          style={[estilos.linha, indice > 0 && estilos.separador, indice % 2 === 1 && estilos.zebra]} testID={linha.testID}
        >
          {linha.antes}
          <View style={{ flex: 1 }}>
            <Text style={estilos.nome}>{linha.nome}</Text>
            {linha.detalhe ? <Text style={estilos.detalhe}>{linha.detalhe}</Text> : null}
          </View>
          {linha.selo ? <Text style={estilos.selo}>{linha.selo}</Text> : null}
          {linha.aoEditar ? <Text style={estilos.editar}>{linha.acao ?? 'Editar'}</Text> : null}
        </Pressable>
      ))}
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  lista: { backgroundColor: tema.branco, borderRadius: 8, borderWidth: 1, borderColor: tema.fio, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 10, paddingVertical: 7 },
  separador: { borderTopWidth: 1, borderTopColor: tema.fio },
  zebra: { backgroundColor: tema.papel },
  nome: { ...tipografia.titulo, color: tema.tinta, fontSize: 13 },
  detalhe: { ...tipografia.texto, color: tema.apagado, fontSize: 11 },
  selo: { ...tipografia.texto, color: tema.apagado, fontSize: 10, borderWidth: 1, borderColor: tema.fio, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  editar: { ...tipografia.titulo, color: tema.tinta, fontSize: 12, textDecorationLine: 'underline' },
}))
