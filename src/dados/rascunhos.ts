import AsyncStorage from '@react-native-async-storage/async-storage'
import { chaveDoRascunho, lerRascunho, type ConteudoOrcamento, type RascunhoOrcamento } from '@/domain/rascunhoOrcamento'

export async function carregarRascunhoOrcamento(usuarioId: string, etapaId: string, numero: number): Promise<RascunhoOrcamento | null> {
  return lerRascunho(await AsyncStorage.getItem(chaveDoRascunho(usuarioId, etapaId, numero)))
}

export async function guardarRascunhoOrcamento(usuarioId: string, etapaId: string, numero: number, conteudo: ConteudoOrcamento, agora: string): Promise<void> {
  const rascunho: RascunhoOrcamento = { ...conteudo, guardadoEm: agora }
  await AsyncStorage.setItem(chaveDoRascunho(usuarioId, etapaId, numero), JSON.stringify(rascunho))
}

export async function apagarRascunhoOrcamento(usuarioId: string, etapaId: string, numero: number): Promise<void> {
  await AsyncStorage.removeItem(chaveDoRascunho(usuarioId, etapaId, numero))
}
