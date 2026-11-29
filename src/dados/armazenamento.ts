import AsyncStorage from '@react-native-async-storage/async-storage'
import { criarBaseInicial } from '@/dados/seed'
import { completarPermissoes } from '@/domain/permissoes'
import { logoVazia, type BaseDados } from '@/domain/tipos'

const CHAVE_BASE = 'as-obras.base.v1'
const CHAVE_SESSAO = 'as-obras.sessao.v1'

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
  return {
    ...lido,
    logo: {
      ...logoVazia(),
      ...lido.logo,
      horizontal: lido.logo?.horizontal ?? null,
      quadrada: lido.logo?.quadrada ?? null,
    },
    perfis: lido.perfis.map((perfil) => ({ ...perfil, permissoes: completarPermissoes(perfil.permissoes) })),
    usuarios: lido.usuarios.map((usuario) => ({ ...usuario, foto: usuario.foto ?? null, apagarFoto: usuario.apagarFoto ?? false })),
  }
}

export async function salvarBase(base: BaseDados): Promise<void> {
  await AsyncStorage.setItem(CHAVE_BASE, JSON.stringify(base))
}

export async function carregarSessao(): Promise<string | null> {
  return AsyncStorage.getItem(CHAVE_SESSAO)
}

export async function salvarSessao(usuarioId: string | null): Promise<void> {
  if (!usuarioId) await AsyncStorage.removeItem(CHAVE_SESSAO)
  else await AsyncStorage.setItem(CHAVE_SESSAO, usuarioId)
}
