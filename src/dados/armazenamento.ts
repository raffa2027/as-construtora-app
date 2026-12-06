import AsyncStorage from '@react-native-async-storage/async-storage'
import { criarBaseInicial } from '@/dados/seed'
import { normalizarBase } from '@/dados/normalizar'
import type { BaseDados } from '@/domain/tipos'

const CHAVE_BASE = 'as-obras.base.v1'
const CHAVE_SESSAO = 'as-obras.sessao.v1'
/** Cópia dos dados da nuvem neste aparelho, só para abrir mais rápido e sem sinal. */
const CHAVE_NUVEM = 'as-obras.base.nuvem.v1'

export async function carregarBase(): Promise<BaseDados> {
  const bruto = await AsyncStorage.getItem(CHAVE_BASE)
  if (!bruto) {
    const inicial = criarBaseInicial()
    await AsyncStorage.setItem(CHAVE_BASE, JSON.stringify(inicial))
    return inicial
  }
  let lido: BaseDados
  try {
    lido = JSON.parse(bruto) as BaseDados
  } catch {
    throw new Error('dados-ilegíveis')
  }
  if (!lido || lido.versao !== 1 || !Array.isArray(lido.usuarios) || !Array.isArray(lido.perfis)) {
    throw new Error('dados-ilegíveis')
  }
  return normalizarBase(lido, !lido.diarios)
}

export async function salvarBase(base: BaseDados): Promise<void> {
  await AsyncStorage.setItem(CHAVE_BASE, JSON.stringify(base))
}

export async function carregarSessao(): Promise<{ usuarioId: string; versao: number } | null> {
  const bruto = await AsyncStorage.getItem(CHAVE_SESSAO)
  if (!bruto) return null
  try {
    const lido = JSON.parse(bruto) as { usuarioId?: string; versao?: number }
    if (lido?.usuarioId) return { usuarioId: lido.usuarioId, versao: lido.versao ?? 0 }
  } catch {
    return { usuarioId: bruto, versao: 0 }
  }
  return null
}

export async function salvarSessao(sessao: { usuarioId: string; versao: number } | null): Promise<void> {
  if (!sessao) await AsyncStorage.removeItem(CHAVE_SESSAO)
  else await AsyncStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao))
}

export async function carregarCacheNuvem(): Promise<BaseDados | null> {
  const bruto = await AsyncStorage.getItem(CHAVE_NUVEM)
  if (!bruto) return null
  try {
    return normalizarBase(JSON.parse(bruto) as BaseDados)
  } catch {
    return null
  }
}

export async function salvarCacheNuvem(base: BaseDados): Promise<void> {
  await AsyncStorage.setItem(CHAVE_NUVEM, JSON.stringify(base))
}

export async function limparCacheNuvem(): Promise<void> {
  await AsyncStorage.removeItem(CHAVE_NUVEM)
}
