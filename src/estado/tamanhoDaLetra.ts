import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'

/** O tamanho da letra é de cada aparelho: não vai para a nuvem. */
const CHAVE = 'as-obras.tamanho-da-letra.v1'

export const TAMANHOS_DA_LETRA = [
  { id: 'pequeno', nome: 'Pequeno', escala: 1 },
  { id: 'medio', nome: 'Médio', escala: 1.1 },
  { id: 'grande', nome: 'Grande', escala: 1.25 },
] as const

export type TamanhoDaLetra = (typeof TAMANHOS_DA_LETRA)[number]['id']

let atual: TamanhoDaLetra = 'pequeno'
const ouvintes = new Set<() => void>()

function definir(tamanho: TamanhoDaLetra) {
  atual = tamanho
  ouvintes.forEach((avisar) => avisar())
}

void AsyncStorage.getItem(CHAVE).then((valor) => {
  if (TAMANHOS_DA_LETRA.some((item) => item.id === valor)) definir(valor as TamanhoDaLetra)
}).catch(() => undefined)

export function escolherTamanhoDaLetra(tamanho: TamanhoDaLetra) {
  definir(tamanho)
  void AsyncStorage.setItem(CHAVE, tamanho)
}

function ouvir(avisar: () => void) {
  ouvintes.add(avisar)
  return () => { ouvintes.delete(avisar) }
}

export function useTamanhoDaLetra(): TamanhoDaLetra {
  return useSyncExternalStore(ouvir, () => atual, () => atual)
}

export function useEscalaDaLetra(): number {
  const tamanho = useTamanhoDaLetra()
  return TAMANHOS_DA_LETRA.find((item) => item.id === tamanho)!.escala
}
