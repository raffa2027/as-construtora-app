import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useSyncExternalStore } from 'react'
import { TODAS_AS_EMPRESAS } from '@/domain/empresaEscolhida'

/** A empresa escolhida no menu principal, lembrada neste aparelho para cada usuário. */

const escolhas = new Map<string, string>()
const ouvintes = new Set<() => void>()
const chave = (usuarioId: string) => `empresa-escolhida:${usuarioId}`

function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte)
  return () => { ouvintes.delete(ouvinte) }
}

function guardar(usuarioId: string, escolha: string) {
  escolhas.set(usuarioId, escolha)
  ouvintes.forEach((ouvinte) => ouvinte())
}

export function escolherEmpresaDeTrabalho(usuarioId: string, escolha: string) {
  guardar(usuarioId, escolha)
  void AsyncStorage.setItem(chave(usuarioId), escolha).catch(() => {})
}

export function useEmpresaEscolhida(usuarioId: string): string {
  const escolha = useSyncExternalStore(assinar, () => escolhas.get(usuarioId) ?? TODAS_AS_EMPRESAS, () => TODAS_AS_EMPRESAS)
  useEffect(() => {
    if (!usuarioId || escolhas.has(usuarioId)) return
    void AsyncStorage.getItem(chave(usuarioId)).then((salva) => { if (salva && !escolhas.has(usuarioId)) guardar(usuarioId, salva) }).catch(() => {})
  }, [usuarioId])
  return escolha
}
