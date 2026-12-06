import { pode } from '@/domain/permissoes'
import type { Resultado } from '@/domain/operacoes'
import type { BaseDados, FuncaoEquipe, Relogio } from '@/domain/tipos'

export const FUNCOES_PADRAO = [
  'Mestre de obras',
  'Encarregado',
  'Pedreiro',
  'Servente',
  'Carpinteiro',
  'Armador',
  'Eletricista',
  'Encanador',
  'Pintor',
  'Gesseiro',
  'Azulejista',
  'Serralheiro',
  'Operador de máquina',
]

function idDaFuncao(nome: string): string {
  return `funcao-${nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`
}

/** Funções que já vêm cadastradas. Os ids são fixos para não duplicar se dois aparelhos criarem juntos. */
export function funcoesPadrao(): FuncaoEquipe[] {
  return FUNCOES_PADRAO.map((nome) => ({ id: idDaFuncao(nome), nome, ativa: true }))
}

export function funcoesAtivas(base: Pick<BaseDados, 'funcoesEquipe'>): FuncaoEquipe[] {
  return base.funcoesEquipe.filter((item) => item.ativa).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

function podeGerir(base: BaseDados, autorId: string): boolean {
  const usuario = base.usuarios.find((item) => item.id === autorId)
  const perfil = usuario ? base.perfis.find((item) => item.id === usuario.perfilId) : undefined
  return Boolean(usuario && perfil && pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'equipes', 'lancar'))
}

function nomeRepetido(base: BaseDados, nome: string, ignorarId: string | null): boolean {
  const alvo = nome.trim().toLocaleLowerCase('pt-BR')
  return base.funcoesEquipe.some((item) => item.id !== ignorarId && item.nome.trim().toLocaleLowerCase('pt-BR') === alvo)
}

/** Cria (id nulo) ou altera uma função. Inativar tira da lista de escolha, mas não apaga os diários antigos. */
export function salvarFuncao(base: BaseDados, autorId: string, id: string | null, entrada: { nome: string; ativa: boolean }, relogio: Relogio): Resultado {
  if (!podeGerir(base, autorId)) return { ok: false, erro: 'Sem permissão para esta ação.' }
  const nome = entrada.nome.trim().replace(/\s+/g, ' ')
  if (nome.length < 2) return { ok: false, erro: 'Informe o nome da função.', erros: { nome: 'Informe o nome da função.' } }
  if (nome.length > 40) return { ok: false, erro: 'Use até 40 caracteres.', erros: { nome: 'Use até 40 caracteres.' } }
  if (nomeRepetido(base, nome, id)) return { ok: false, erro: 'Já existe uma função com este nome.', erros: { nome: 'Já existe uma função com este nome.' } }
  if (id) {
    if (!base.funcoesEquipe.some((item) => item.id === id)) return { ok: false, erro: 'Função não encontrada.' }
    return { ok: true, id, base: { ...base, funcoesEquipe: base.funcoesEquipe.map((item) => (item.id === id ? { ...item, nome, ativa: entrada.ativa } : item)) } }
  }
  const novoId = relogio.novoId()
  return { ok: true, id: novoId, base: { ...base, funcoesEquipe: [...base.funcoesEquipe, { id: novoId, nome, ativa: true }] } }
}
