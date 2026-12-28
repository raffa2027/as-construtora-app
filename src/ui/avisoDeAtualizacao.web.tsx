import { useEffect, useState } from 'react'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { temVersaoNova } from '@/domain/versaoWeb'
import { estilosDoTema } from '@/ui/estilosDoTema'
import { tema, tipografia } from '@/ui/tema'
import { Text } from '@/ui/texto'

const CONFERIR_A_CADA = 5 * 60_000

/** Avisa que saiu versão nova do site: confere ao voltar para o app e de tempos em tempos. */
export function AvisoDeAtualizacao() {
  const [nova, setNova] = useState(false)
  const insets = useSafeAreaInsets()

  useEffect(() => {
    let parado = false
    async function conferir() {
      if (document.visibilityState !== 'visible') return
      try {
        const pagina = await (await fetch('/', { cache: 'no-store' })).text()
        const carregados = [...document.querySelectorAll('script[src]')].map((item) => new URL((item as HTMLScriptElement).src).pathname)
        if (!parado && temVersaoNova(pagina, carregados)) setNova(true)
      } catch {
        // Sem internet: confere na próxima vez.
      }
    }
    void conferir()
    const relogio = setInterval(() => void conferir(), CONFERIR_A_CADA)
    document.addEventListener('visibilitychange', conferir)
    return () => {
      parado = true
      clearInterval(relogio)
      document.removeEventListener('visibilitychange', conferir)
    }
  }, [])

  if (!nova) return null
  return (
    <View style={[estilos.faixa, { bottom: insets.bottom + 68 }]} testID="aviso-atualizacao">
      <View style={{ flex: 1 }}>
        <Text style={estilos.titulo}>Nova versão disponível</Text>
        <Text style={estilos.detalhe}>Salve o que estiver fazendo e atualize.</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Atualizar" testID="atualizar-versao" style={estilos.botao} onPress={() => window.location.reload()}>
        <Text style={estilos.botaoTexto}>Atualizar</Text>
      </Pressable>
    </View>
  )
}

const estilos = estilosDoTema(() => ({
  faixa: { position: 'absolute', left: 12, right: 12, maxWidth: 480, marginHorizontal: 'auto', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, backgroundColor: tema.primaria, borderWidth: 2, borderColor: tema.dourado, zIndex: 50 },
  titulo: { ...tipografia.titulo, color: tema.sobrePrimaria, fontSize: 15 },
  detalhe: { ...tipografia.texto, color: tema.sobrePrimaria, fontSize: 13, opacity: 0.8 },
  botao: { backgroundColor: tema.dourado, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  botaoTexto: { ...tipografia.titulo, color: tema.primaria, fontSize: 14 },
}))
