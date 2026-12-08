import AsyncStorage from '@react-native-async-storage/async-storage'
import { Platform } from 'react-native'
import type { AvisoAgendado } from '@/domain/avisos'

const CHAVE = 'as-obras.lembrete-avanco.v1'
const CANAL = 'avisos-da-obra'

export const lembreteDisponivel = true

export async function lembreteLigado(): Promise<boolean> {
  return (await AsyncStorage.getItem(CHAVE)) !== null
}

/** Pede permissão e passa a avisar neste aparelho. Devolve falso se a pessoa não permitir notificações. */
export async function ligarLembrete(plano: AvisoAgendado[]): Promise<boolean> {
  const Notificacoes = await import('expo-notifications')
  if (Platform.OS === 'android') {
    await Notificacoes.setNotificationChannelAsync(CANAL, { name: 'Avisos da obra', importance: Notificacoes.AndroidImportance.DEFAULT })
  }
  let permissao = await Notificacoes.getPermissionsAsync()
  if (!permissao.granted) permissao = await Notificacoes.requestPermissionsAsync()
  if (!permissao.granted) return false
  await AsyncStorage.setItem(CHAVE, (await AsyncStorage.getItem(CHAVE)) ?? '[]')
  await reagendar(plano)
  return true
}

let fila: Promise<void> = Promise.resolve()

/** Troca os avisos agendados pelos do plano. Não faz nada se os avisos estiverem desligados. */
export function reagendar(plano: AvisoAgendado[]): Promise<void> {
  // Uma troca de cada vez, para não sobrar aviso antigo agendado.
  fila = fila.catch(() => undefined).then(() => trocar(plano))
  return fila
}

async function trocar(plano: AvisoAgendado[]): Promise<void> {
  if (!(await lembreteLigado())) return
  const Notificacoes = await import('expo-notifications')
  Notificacoes.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  })
  await cancelarAgendados()
  const ids: string[] = []
  for (const aviso of plano) {
    const quando = new Date(`${aviso.data}T${aviso.hora}:00`)
    if (quando.getTime() <= Date.now()) continue
    ids.push(await Notificacoes.scheduleNotificationAsync({
      content: { title: aviso.titulo, body: aviso.corpo },
      trigger: { type: Notificacoes.SchedulableTriggerInputTypes.DATE, date: quando, channelId: CANAL },
    }))
    // Gravado a cada passo: se o app fechar no meio, o próximo agendamento ainda cancela estes.
    await AsyncStorage.setItem(CHAVE, JSON.stringify(ids))
  }
  await AsyncStorage.setItem(CHAVE, JSON.stringify(ids))
}

async function cancelarAgendados(): Promise<void> {
  const Notificacoes = await import('expo-notifications')
  const ids = JSON.parse((await AsyncStorage.getItem(CHAVE)) ?? '[]') as string[]
  for (const id of ids) await Notificacoes.cancelScheduledNotificationAsync(id)
}

export async function desligarLembrete(): Promise<void> {
  await fila.catch(() => undefined)
  await cancelarAgendados()
  await AsyncStorage.removeItem(CHAVE)
}

/** Mostra uma notificação agora, neste aparelho. Só se a pessoa ligou as notificações e o aparelho permite. */
export async function avisarAgora(titulo: string, corpo: string): Promise<void> {
  if (Platform.OS === 'web' || !(await lembreteLigado())) return
  const Notificacoes = await import('expo-notifications')
  const permissao = await Notificacoes.getPermissionsAsync()
  if (!permissao.granted) return
  Notificacoes.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  })
  await Notificacoes.scheduleNotificationAsync({ content: { title: titulo, body: corpo }, trigger: null })
}
