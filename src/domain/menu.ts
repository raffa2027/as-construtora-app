import { pode } from '@/domain/permissoes'
import type { BaseDados, Modulo, Perfil, Usuario } from '@/domain/tipos'

export type IconeMenu = 'inicio' | 'alertas' | 'conversas' | 'configuracoes' | 'usuarios' | 'perfis' | 'obras' | 'documentos-empresa' | 'documentos-obras' | 'parceiros'

export type ItemMenu = { id: IconeMenu; titulo: string; curto: string; rota: string }

/** Menu lateral da tela inicial, na ordem em que aparece. */
const ITENS: (ItemMenu & { modulo?: Modulo })[] = [
  { id: 'inicio', titulo: 'Início', curto: 'Início', rota: '/' },
  { id: 'alertas', titulo: 'Alertas', curto: 'Alertas', rota: '/alertas' },
  { id: 'conversas', titulo: 'Conversas', curto: 'Conversas', rota: '/conversas' },
  { id: 'configuracoes', titulo: 'Configurações', curto: 'Ajustes', rota: '/configuracoes', modulo: 'configuracao_empresa' },
  { id: 'usuarios', titulo: 'Usuários', curto: 'Usuários', rota: '/usuarios', modulo: 'usuarios' },
  { id: 'perfis', titulo: 'Perfis', curto: 'Perfis', rota: '/usuarios/perfis', modulo: 'usuarios' },
  { id: 'obras', titulo: 'Cadastro de obras', curto: 'Obras', rota: '/obras', modulo: 'obras' },
  { id: 'documentos-empresa', titulo: 'Documentos da empresa', curto: 'Doc. empresa', rota: '/documentos/empresa', modulo: 'documentos_empresa' },
  { id: 'documentos-obras', titulo: 'Documentos das obras', curto: 'Doc. obras', rota: '/documentos/obras', modulo: 'documentos_obra' },
  { id: 'parceiros', titulo: 'Cadastro de parceiros', curto: 'Parceiros', rota: '/cadastros/pessoas', modulo: 'fornecedores' },
]

export function itensDoMenu(base: BaseDados, usuario: Usuario, perfil: Perfil): ItemMenu[] {
  return ITENS
    .filter((item) => !item.modulo || pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, item.modulo, 'ver'))
    .map(({ id, titulo, curto, rota }) => ({ id, titulo, curto, rota }))
}
