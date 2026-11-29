import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { ProvedorSessao } from '@/estado/sessao'
import { tema } from '@/ui/tema'

export default function LayoutRaiz() {
  return (
    <SafeAreaProvider>
      <ProvedorSessao>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: tema.fundo } }} />
      </ProvedorSessao>
    </SafeAreaProvider>
  )
}
