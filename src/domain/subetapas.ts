import { limparNome, semAcento } from '@/domain/estrutura'
import type { Resultado } from '@/domain/operacoes'
import { obrasVisiveis, pode } from '@/domain/permissoes'
import type { Acao, BaseDados, Etapa, Relogio, SubEtapa } from '@/domain/tipos'

/** Sugestão de sub-etapas para a etapa Fundação, que a pessoa pode editar depois. */
export const SUBETAPAS_FUNDACAO: readonly string[] = [
  'Furar o tubulão',
  'Armação do tubulão',
  'Concretagem do tubulão',
  'Fôrma de vigas baldrame e blocos',
  'Armação de vigas baldrame e blocos',
  'Concretagem de vigas baldrame e blocos',
]

export function subetapasDaEtapa(etapa: Pick<Etapa, 'subetapas'>): SubEtapa[] {
  return etapa.subetapas ?? []
}

/**
 * Percentual da etapa: média das sub-etapas, todas com o mesmo peso.
 * Só chega a 100 quando todas chegam; só fica em 0 quando todas estão em 0.
 */
export function percentualDaEtapa(subetapas: SubEtapa[], valores: Record<string, number>): number {
  if (!subetapas.length) return 0
  const lista = subetapas.map((sub) => valores[sub.id] ?? 0)
  const media = Math.round(lista.reduce((soma, valor) => soma + valor, 0) / lista.length)
  if (media >= 100 && lista.some((valor) => valor < 100)) return 99
  if (media <= 0 && lista.some((valor) => valor > 0)) return 1
  return media
}

function contexto(base: BaseDados, autorId: string, etapaId: string, acao: Acao): { ok: true; etapa: Etapa } | { ok: false; erro: string } {
  const etapa = base.etapas.find((item) => item.id === etapaId)
  if (!etapa) return { ok: false, erro: 'Etapa não encontrada.' }
  const usuario = base.usuarios.find((item) => item.id === autorId)
  const perfil = usuario && base.perfis.find((item) => item.id === usuario.perfilId)
  if (!usuario || !perfil || !pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'etapas', acao)) {
    return { ok: false, erro: 'Seu perfil não pode alterar as sub-etapas.' }
  }
  if (!obrasVisiveis(base, usuario, perfil).some((obra) => obra.id === etapa.obraId)) return { ok: false, erro: 'Obra não encontrada.' }
  return { ok: true, etapa }
}

function trocar(base: BaseDados, etapaId: string, subetapas: SubEtapa[]): BaseDados {
  return { ...base, etapas: base.etapas.map((etapa) => (etapa.id === etapaId ? { ...etapa, subetapas } : etapa)) }
}

/** Inclui uma sub-etapa no fim da lista da etapa. */
export function adicionarSubetapa(base: BaseDados, autorId: string, etapaId: string, nome: string, relogio: Relogio): Resultado {
  const atual = contexto(base, autorId, etapaId, 'lancar')
  if (!atual.ok) return atual
  const limpo = limparNome(nome)
  if (!limpo) return { ok: false, erro: 'Informe o nome da sub-etapa.', erros: { subetapa: 'Informe o nome da sub-etapa.' } }
  const lista = subetapasDaEtapa(atual.etapa)
  if (lista.some((sub) => semAcento(sub.nome) === semAcento(limpo))) {
    return { ok: false, erro: 'Esta etapa já tem uma sub-etapa com este nome.', erros: { subetapa: 'Esta etapa já tem uma sub-etapa com este nome.' } }
  }
  return { ok: true, base: trocar(base, etapaId, [...lista, { id: relogio.novoId(), nome: limpo }]) }
}

/** Inclui de uma vez as sub-etapas sugeridas, pulando as que já existem. */
export function adicionarSubetapasSugeridas(base: BaseDados, autorId: string, etapaId: string, nomes: readonly string[], relogio: Relogio): Resultado {
  let atual = base
  for (const nome of nomes) {
    const resultado = adicionarSubetapa(atual, autorId, etapaId, nome, relogio)
    if (resultado.ok) atual = resultado.base
    else if (!resultado.erro.startsWith('Esta etapa já tem')) return resultado
  }
  return { ok: true, base: atual }
}

export function removerSubetapa(base: BaseDados, autorId: string, etapaId: string, subetapaId: string): Resultado {
  const atual = contexto(base, autorId, etapaId, 'excluir')
  if (!atual.ok) return atual
  const lista = subetapasDaEtapa(atual.etapa)
  if (!lista.some((sub) => sub.id === subetapaId)) return { ok: false, erro: 'Sub-etapa não encontrada.' }
  return { ok: true, base: trocar(base, etapaId, lista.filter((sub) => sub.id !== subetapaId)) }
}
