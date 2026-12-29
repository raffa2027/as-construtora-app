import { Stack, useRouter } from 'expo-router'
import { useEffect } from 'react'
import { useSessao } from '@/estado/sessao'
import { NotificarMensagens } from '@/telas/NotificarMensagens'
import { NotificarOrcamentos } from '@/telas/NotificarOrcamentos'
import { GerarContasRecorrentes } from '@/telas/GerarContasRecorrentes'
import { SincronizarAvisos } from '@/telas/SincronizarAvisos'
import { TrocaSenhaTela } from '@/telas/TrocaSenhaTela'
import { Carregando, Faixa, Tela } from '@/ui/componentes'
import { tema } from '@/ui/tema'

export default function LayoutApp() {
  const { pronto, usuario, erroLeitura } = useSessao()
  const router = useRouter()

  useEffect(() => {
    if (pronto && !usuario && !erroLeitura) router.replace('/login')
  }, [pronto, usuario, erroLeitura, router])

  if (!pronto || !usuario) {
    if (erroLeitura) {
      return (
        <Tela titulo="Não foi possível abrir" voltar={false}>
          <Faixa tom="erro" texto={erroLeitura} />
        </Tela>
      )
    }
    return <Carregando />
  }

  if (usuario.trocaSenhaObrigatoria) return <TrocaSenhaTela />

  return (
    <>
      <SincronizarAvisos />
      <GerarContasRecorrentes />
      <NotificarOrcamentos />
      <NotificarMensagens />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: tema.fundo } }} />
    </>
  )
}
