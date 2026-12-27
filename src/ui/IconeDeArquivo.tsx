import { View } from 'react-native'
import { tipoDeArquivo } from '@/domain/tipoDeArquivo'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

/** Folha pequena com o tipo do arquivo em cor. */
export function IconeDeArquivo({ nome, mime }: { nome: string; mime: string }) {
  const tipo = tipoDeArquivo(nome, mime)
  return (
    <View style={estilos.area} accessibilityLabel={tipo.nome}>
      <View style={estilos.folha} />
      <View style={[estilos.etiqueta, { backgroundColor: tipo.cor }]}><Text style={estilos.sigla}>{tipo.sigla}</Text></View>
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  area: { width: 30, height: 30, justifyContent: 'flex-end' },
  folha: { position: 'absolute', left: 4, top: 0, width: 24, height: 30, borderRadius: 3, borderWidth: 1, borderColor: tema.fio, backgroundColor: '#FFFFFF' },
  etiqueta: { alignSelf: 'flex-start', borderRadius: 2, paddingHorizontal: 3, marginBottom: 4 },
  sigla: { ...tipografia.titulo, color: '#FFFFFF', fontSize: 8, lineHeight: 11 },
}))
