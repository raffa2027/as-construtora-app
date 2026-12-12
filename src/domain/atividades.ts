import type { Resultado } from '@/domain/operacoes'
import { podeCorrigirMateriais, podeEditarMateriais, podeVerMateriais } from '@/domain/pedidos'
import type { AtividadeEmpreitada, BaseDados } from '@/domain/tipos'

/**
 * Banco de atividades de empreitada (alvenaria, reboco, pintura…), geral da empresa. Quem lança pedidos cadastra uma atividade nova
 * na hora da necessidade; corrigir, inativar ou excluir é só de quem aprova (o administrador). Mesma regra da lista de materiais.
 */

export const SEM_PERMISSAO_ATIVIDADE = 'Você não tem permissão para cadastrar atividades.'
export const SO_ADMIN_CORRIGE_ATIVIDADE = 'Só o administrador corrige, inativa ou exclui uma atividade que já está na lista.'

export const podeVerAtividades = podeVerMateriais
export const podeCadastrarAtividade = podeEditarMateriais
export const podeCorrigirAtividades = podeCorrigirMateriais

/** Nome sem acento, em minúsculas e sem espaços sobrando, para achar a atividade repetida. */
export function chaveDaAtividade(nome: string): string {
  return nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

export function atividadesOrdenadas(base: Pick<BaseDados, 'atividadesEmpreitada'>): AtividadeEmpreitada[] {
  return [...base.atividadesEmpreitada].sort((a, b) => Number(Boolean(a.inativo)) - Number(Boolean(b.inativo)) || a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** Contratos e empreiteiros que usam a atividade. */
export function usoDaAtividade(base: BaseDados, atividadeId: string): { contratos: number; empreiteiros: number } {
  return {
    contratos: base.contratosEmpreitada.filter((item) => item.atividadeId === atividadeId).length,
    empreiteiros: base.pessoas.filter((item) => item.atividadeIds?.includes(atividadeId)).length,
  }
}

export function salvarAtividade(base: BaseDados, autorId: string, entrada: { id?: string | null; nome: string }, id: () => string): Resultado {
  if (!podeCadastrarAtividade(base, autorId)) return { ok: false, erro: SEM_PERMISSAO_ATIVIDADE }
  if (entrada.id && !podeCorrigirAtividades(base, autorId)) return { ok: false, erro: SO_ADMIN_CORRIGE_ATIVIDADE }
  const nome = entrada.nome.trim().replace(/\s+/g, ' ')
  if (!nome) return { ok: false, erro: 'Informe o nome da atividade.', erros: { nome: 'Informe o nome.' } }
  if (base.atividadesEmpreitada.some((item) => item.id !== entrada.id && chaveDaAtividade(item.nome) === chaveDaAtividade(nome))) {
    return { ok: false, erro: 'Esta atividade já está na lista.', erros: { nome: 'Já está na lista.' } }
  }
  const existente = entrada.id ? base.atividadesEmpreitada.find((item) => item.id === entrada.id) : null
  if (entrada.id && !existente) return { ok: false, erro: 'Atividade não encontrada.' }
  const atividade: AtividadeEmpreitada = { id: existente?.id ?? id(), nome, ...(existente?.inativo ? { inativo: true } : {}) }
  const atividadesEmpreitada = existente ? base.atividadesEmpreitada.map((item) => (item.id === atividade.id ? atividade : item)) : [...base.atividadesEmpreitada, atividade]
  // O nome guardado nos contratos acompanha a correção.
  const contratosEmpreitada = existente
    ? base.contratosEmpreitada.map((contrato) => (contrato.atividadeId === atividade.id ? { ...contrato, atividade: atividade.nome } : contrato))
    : base.contratosEmpreitada
  return { ok: true, id: atividade.id, base: { ...base, atividadesEmpreitada, contratosEmpreitada } }
}

/** Inativar tira a atividade da escolha nos contratos novos; o que já foi feito não muda. Só o administrador. */
export function definirAtividadeAtiva(base: BaseDados, autorId: string, atividadeId: string, ativa: boolean): Resultado {
  if (!podeCadastrarAtividade(base, autorId)) return { ok: false, erro: SEM_PERMISSAO_ATIVIDADE }
  if (!podeCorrigirAtividades(base, autorId)) return { ok: false, erro: SO_ADMIN_CORRIGE_ATIVIDADE }
  if (!base.atividadesEmpreitada.some((item) => item.id === atividadeId)) return { ok: false, erro: 'Atividade não encontrada.' }
  const atividadesEmpreitada = base.atividadesEmpreitada.map((item) => {
    if (item.id !== atividadeId) return item
    const { inativo: _antigo, ...resto } = item
    return ativa ? resto : { ...resto, inativo: true }
  })
  return { ok: true, id: atividadeId, base: { ...base, atividadesEmpreitada } }
}

export function excluirAtividade(base: BaseDados, autorId: string, atividadeId: string): Resultado {
  if (!podeCadastrarAtividade(base, autorId)) return { ok: false, erro: SEM_PERMISSAO_ATIVIDADE }
  if (!podeCorrigirAtividades(base, autorId)) return { ok: false, erro: SO_ADMIN_CORRIGE_ATIVIDADE }
  if (!base.atividadesEmpreitada.some((item) => item.id === atividadeId)) return { ok: false, erro: 'Atividade não encontrada.' }
  const uso = usoDaAtividade(base, atividadeId)
  if (uso.contratos > 0) return { ok: false, erro: 'Esta atividade já está em contrato. Inative em vez de excluir.' }
  if (uso.empreiteiros > 0) return { ok: false, erro: 'Esta atividade está no cadastro de empreiteiros. Tire de lá antes de excluir, ou inative.' }
  return { ok: true, base: { ...base, atividadesEmpreitada: base.atividadesEmpreitada.filter((item) => item.id !== atividadeId) } }
}
