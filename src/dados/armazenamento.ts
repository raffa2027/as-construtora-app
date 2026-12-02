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
      horizontalEscura: lido.logo?.horizontalEscura ?? null,
      quadradaEscura: lido.logo?.quadradaEscura ?? null,
    },
    perfis: lido.perfis.map((perfil) => ({ ...perfil, permissoes: completarPermissoes(perfil.permissoes) })),
    usuarios: lido.usuarios.map((usuario) => ({
      ...usuario,
      foto: usuario.foto ?? null,
      apagarFoto: usuario.apagarFoto ?? false,
      trocaSenhaObrigatoria: usuario.trocaSenhaObrigatoria ?? false,
      bloqueado: usuario.bloqueado ?? false,
      tentativasFalhas: usuario.tentativasFalhas ?? 0,
      bloqueioAte: usuario.bloqueioAte ?? null,
      sessaoVersao: usuario.sessaoVersao ?? 0,
    })),
    obras: (lido.obras ?? []).map((obra) => ({ ...obra, campos: obra.campos ?? [] })),
    unidades: (lido.unidades ?? []).map((unidade) => ({
      ...unidade,
      bloco: unidade.bloco ?? '',
      andar: unidade.andar ?? unidade.andarOuBloco ?? '',
      caracteristicas: unidade.caracteristicas ?? unidade.tipologia ?? '',
      andarOuBloco: unidade.andarOuBloco ?? [unidade.bloco, unidade.andar].filter(Boolean).join(' · '),
      tipologia: unidade.tipologia ?? unidade.caracteristicas ?? '',
      valoresCampos: unidade.valoresCampos ?? [],
    })),
    pessoas: (lido.pessoas ?? []).map((pessoa) => {
      const guardada = pessoa as typeof pessoa & { contato?: string }
      const { contato, ...resto } = guardada
      return {
        ...resto,
        papeis: resto.papeis ?? [],
        telefone: resto.telefone || contato || '',
        cep: resto.cep ?? '',
        logradouro: resto.logradouro ?? '',
        numero: resto.numero ?? '',
        complemento: resto.complemento ?? '',
        bairro: resto.bairro ?? '',
        cidade: resto.cidade ?? '',
        uf: resto.uf ?? '',
      }
    }),
    alteracoesUnidade: lido.alteracoesUnidade ?? [],
    tiposDocumento: (lido.tiposDocumento ?? []).map((tipo) => ({ ...tipo, exigidoNaVenda: tipo.exigidoNaVenda ?? false })),
    revisoes: (lido.revisoes ?? []).map((revisao) => ({
      ...revisao,
      excluida: revisao.excluida ?? false,
      excluidaEm: revisao.excluidaEm ?? null,
      excluidaPorId: revisao.excluidaPorId ?? null,
      excluidaPorNome: revisao.excluidaPorNome ?? null,
      motivoExclusao: revisao.motivoExclusao ?? null,
    })),
    eventosAcesso: lido.eventosAcesso ?? [],
    recuperacoesEmail: lido.recuperacoesEmail ?? [],
    configuracao: lido.configuracao ?? { recuperacaoEmailLigada: false, doisFatoresMasterAtivo: false },
  }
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
