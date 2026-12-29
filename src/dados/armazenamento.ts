import AsyncStorage from '@react-native-async-storage/async-storage'
import { criarBaseInicial } from '@/dados/seed'
import { normalizarBase } from '@/dados/normalizar'
import type { BaseDados } from '@/domain/tipos'
import { totalPendencias, type Pendencias } from '@/nuvem/pendencias'

const CHAVE_BASE = 'as-obras.base.v1'
const CHAVE_SESSAO = 'as-obras.sessao.v1'
/** Cópia dos dados da nuvem neste aparelho, só para abrir mais rápido e sem sinal. */
const CHAVE_NUVEM = 'as-obras.base.nuvem.v1'
const CHAVE_PENDENCIAS = 'as-obras.pendencias.nuvem.v1'
const CHAVE_ULTIMO_USUARIO = 'as-obras.usuario.nuvem.v1'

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
  await AsyncStorage.removeItem(CHAVE_PENDENCIAS)
  await AsyncStorage.removeItem(CHAVE_ULTIMO_USUARIO)
}

const chaveGuardado = (usuarioId: string) => `as-obras.guardado.nuvem.v1.${usuarioId}`

/**
 * Entrou outra pessoa neste aparelho sem a anterior ter saído: os dados dela saem da frente.
 * Só o que ainda não foi enviado fica guardado, em separado, para ela mesma quando voltar.
 */
export async function guardarDeLado(usuarioId: string): Promise<void> {
  const [base, pendencias] = await Promise.all([AsyncStorage.getItem(CHAVE_NUVEM), AsyncStorage.getItem(CHAVE_PENDENCIAS)])
  if (base && pendencias) await AsyncStorage.setItem(chaveGuardado(usuarioId), JSON.stringify({ base, pendencias }))
  await limparCacheNuvem()
}

/** Devolve ao lugar o que foi guardado quando outra pessoa entrou. */
export async function retomarGuardado(usuarioId: string): Promise<void> {
  const bruto = await AsyncStorage.getItem(chaveGuardado(usuarioId))
  if (!bruto) return
  const { base, pendencias } = JSON.parse(bruto) as { base: string; pendencias: string }
  await AsyncStorage.setItem(CHAVE_NUVEM, base)
  await AsyncStorage.setItem(CHAVE_PENDENCIAS, pendencias)
  await AsyncStorage.removeItem(chaveGuardado(usuarioId))
}

/** A marca de quem usou este aparelho por último, para a tela de entrada. Não é apagada ao sair. */
export type MarcaDoAparelho = Pick<BaseDados, 'logo' | 'aparencia'>

export async function carregarMarca(): Promise<MarcaDoAparelho | null> {
  const bruto = await AsyncStorage.getItem('as-obras.marca.v1')
  return bruto ? (JSON.parse(bruto) as MarcaDoAparelho) : null
}

export async function salvarMarca(marca: MarcaDoAparelho): Promise<void> {
  await AsyncStorage.setItem('as-obras.marca.v1', JSON.stringify(marca))
}

/** Alterações feitas sem internet, esperando para subir. Só ids: o conteúdo está no cache dos dados. */
export async function carregarPendencias(): Promise<Pendencias> {
  const bruto = await AsyncStorage.getItem(CHAVE_PENDENCIAS)
  if (!bruto) return {}
  try {
    return JSON.parse(bruto) as Pendencias
  } catch {
    return {}
  }
}

export async function salvarPendencias(pendencias: Pendencias): Promise<void> {
  if (totalPendencias(pendencias) === 0) await AsyncStorage.removeItem(CHAVE_PENDENCIAS)
  else await AsyncStorage.setItem(CHAVE_PENDENCIAS, JSON.stringify(pendencias))
}

/** Quem estava logado, para abrir o app sem internet quando o login precisa ser renovado. */
export async function carregarUltimoUsuario(): Promise<string | null> {
  return AsyncStorage.getItem(CHAVE_ULTIMO_USUARIO)
}

export async function salvarUltimoUsuario(id: string): Promise<void> {
  await AsyncStorage.setItem(CHAVE_ULTIMO_USUARIO, id)
}
