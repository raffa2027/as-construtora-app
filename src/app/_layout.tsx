import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { ProvedorSessao } from '@/estado/sessao'
import { IconeDaConstrutora } from '@/ui/iconeDaConstrutora'
import { AvisoDeAtualizacao } from '@/ui/avisoDeAtualizacao'
import { ConfirmacaoFlutuante } from '@/ui/confirmacao'
import { fontesCarregadas } from '@/ui/fontes'
import { PreviaDePdf } from '@/ui/previaPdf'
import { tema } from '@/ui/tema'

SplashScreen.preventAutoHideAsync().catch(() => undefined)

export default function LayoutRaiz() {
  const [carregadas, erro] = useFonts(fontesCarregadas)

  useEffect(() => {
    if (carregadas || erro) SplashScreen.hideAsync().catch(() => undefined)
  }, [carregadas, erro])

  if (!carregadas && !erro) return null

  return (
    <SafeAreaProvider>
      <ProvedorSessao>
        <StatusBar style="light" />
        <IconeDaConstrutora />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: tema.fundo } }} />
        <ConfirmacaoFlutuante />
        <PreviaDePdf />
        <AvisoDeAtualizacao />
      </ProvedorSessao>
    </SafeAreaProvider>
  )
}
