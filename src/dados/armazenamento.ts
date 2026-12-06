import AsyncStorage from '@react-native-async-storage/async-storage'
import { criarBaseInicial } from '@/dados/seed'
import { avisosPadrao } from '@/domain/avisos'
import { estruturaVazia } from '@/domain/estrutura'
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
    perfis: lido.perfis.map((perfil) => {
      const permissoes = completarPermissoes(perfil.permissoes)
      // Na chegada do diário, o encarregado passa a consultá-lo.
      if (!lido.diarios && perfil.codigo === 'encarregado') permissoes.diario = { ...permissoes.diario, ver: true }
      return { ...perfil, permissoes }
    }),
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
    obras: (lido.obras ?? []).map((obra) => ({ ...obra, campos: obra.campos ?? [], estrutura: { ...estruturaVazia(), ...obra.estrutura } })),
    unidades: (lido.unidades ?? []).map((unidade) => ({
      ...unidade,
      bloco: unidade.bloco ?? '',
      andar: unidade.andar ?? unidade.andarOuBloco ?? '',
      caracteristicas: unidade.caracteristicas ?? unidade.tipologia ?? '',
      andarOuBloco: unidade.andarOuBloco ?? [unidade.bloco, unidade.andar].filter(Boolean).join(' · '),
      tipologia: unidade.tipologia ?? unidade.caracteristicas ?? '',
      valoresCampos: unidade.valoresCampos ?? [],
    })),
    etapas: (lido.etapas ?? []).map((etapa) => ({ ...etapa, bloco: etapa.bloco ?? '' })),
    avancos: lido.avancos ?? [],
    diarios: lido.diarios ?? [],
    avisos: {
      regras: { ...avisosPadrao().regras, ...lido.avisos?.regras },
      horasPorUsuario: lido.avisos?.horasPorUsuario ?? {},
    },
    tiposDocumento: (lido.tiposDocumento ?? []).map((tipo) => ({ ...tipo, porUnidade: tipo.porUnidade ?? false })),
    documentos: (lido.documentos ?? []).map((documento) => ({ ...documento, unidadeId: documento.unidadeId ?? null })),
    pessoas: (lido.pessoas ?? []).map((pessoa) => ({ ...pessoa, papeis: pessoa.papeis ?? [] })),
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
