import { pode } from '@/domain/permissoes'
import type { Resultado } from '@/domain/operacoes'
import type { AlteracaoParceiro, BaseDados, Relogio } from '@/domain/tipos'

/** Só o administrador (quem aprova em Parceiros) vê e marca as edições feitas por engenheiros. */
export function podeVerAlteracoesDeParceiro(base: BaseDados, usuarioId: string): boolean {
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  const perfil = usuario ? base.perfis.find((item) => item.id === usuario.perfilId) : undefined
  return Boolean(usuario && perfil && pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'fornecedores', 'aprovar'))
}

export function alteracoesNaoVistas(base: BaseDados, usuarioId: string, pessoaId?: string): AlteracaoParceiro[] {
  if (!podeVerAlteracoesDeParceiro(base, usuarioId)) return []
  return base.alteracoesParceiro.filter((item) => !item.vistoEm && (!pessoaId || item.pessoaId === pessoaId)).sort((a, b) => a.em.localeCompare(b.em))
}

export function marcarAlteracaoVista(base: BaseDados, autorId: string, alteracaoId: string, relogio: Relogio): Resultado {
  if (!podeVerAlteracoesDeParceiro(base, autorId)) return { ok: false, erro: 'Só o administrador marca uma alteração como vista.' }
  const alteracao = base.alteracoesParceiro.find((item) => item.id === alteracaoId)
  if (!alteracao) return { ok: false, erro: 'Alteração não encontrada.' }
  const nome = base.usuarios.find((item) => item.id === autorId)?.nome ?? ''
  const alteracoesParceiro = base.alteracoesParceiro.map((item) => (item.id === alteracaoId ? { ...item, vistoEm: relogio.agora(), vistoPorNome: nome } : item))
  return { ok: true, id: alteracaoId, base: { ...base, alteracoesParceiro } }
}
