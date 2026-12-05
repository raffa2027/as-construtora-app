import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'

const CHAVE = 'as-obras.lembrete-avanco.v1'
const HORA = 16
const CANAL = 'lembrete-avanco'

export const lembreteDisponivel = true
export const horaDoLembrete = `${HORA}h`

export async function lembreteLigado(): Promise<boolean> {
  return (await AsyncStorage.getItem(CHAVE)) !== null
}

/**
 * Agenda no próprio aparelho um aviso semanal para cada dia informado (1 = segunda … 7 = domingo).
 * Devolve falso se a pessoa não permitir notificações.
 */
export async function ligarLembrete(dias: number[]): Promise<boolean> {
  const Notificacoes = await import('expo-notifications')
  if (Platform.OS === 'android') {
    await Notificacoes.setNotificationChannelAsync(CANAL, { name: 'Lembrete de avanço', importance: Notificacoes.AndroidImportance.DEFAULT })
  }
  let permissao = await Notificacoes.getPermissionsAsync()
  if (!permissao.granted) permissao = await Notificacoes.requestPermissionsAsync()
  if (!permissao.granted) return false
  await cancelarAgendados()
  Notificacoes.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  })
  const ids: string[] = []
  for (const dia of new Set(dias)) {
    ids.push(await Notificacoes.scheduleNotificationAsync({
      content: { title: 'Avanço da obra', body: 'Hoje é dia de lançar o avanço semanal.' },
      trigger: {
        type: Notificacoes.SchedulableTriggerInputTypes.WEEKLY,
        // No Expo, 1 é domingo.
        weekday: (dia % 7) + 1,
        hour: HORA,
        minute: 0,
        channelId: CANAL,
      },
    }))
  }
  await AsyncStorage.setItem(CHAVE, JSON.stringify(ids))
  return true
}

async function cancelarAgendados(): Promise<void> {
  const Notificacoes = await import('expo-notifications')
  const ids = JSON.parse((await AsyncStorage.getItem(CHAVE)) ?? '[]') as string[]
  for (const id of ids) await Notificacoes.cancelScheduledNotificationAsync(id)
}

export async function desligarLembrete(): Promise<void> {
  await cancelarAgendados()
  await AsyncStorage.removeItem(CHAVE)
}
