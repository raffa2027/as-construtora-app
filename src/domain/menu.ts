import { pode } from '@/domain/permissoes'
import type { Acao, BaseDados, Modulo, Perfil, Usuario } from '@/domain/tipos'

export type IconeMenu = 'inicio' | 'alertas' | 'conversas' | 'configuracoes' | 'usuarios' | 'perfis' | 'obras' | 'documentos-empresa' | 'documentos-obras' | 'parceiros' | 'equipes' | 'modelo-etapas' | 'sinapi' | 'aprovacoes' | 'aprovacoes-pedidos' | 'materiais' | 'estoque' | 'comparativo' | 'notas' | 'maodeobra' | 'pagamentos' | 'atividades' | 'categorias-despesa' | 'despesas-empresa' | 'contas-a-pagar' | 'resumo-empresa'
  | 'dados-obra' | 'documentos-obra' | 'cronograma' | 'diario' | 'orcamento' | 'compras' | 'empreitadas' | 'valores' | 'resumo-despesas' | 'equipe-tecnica'

export type ItemMenu = { id: IconeMenu; titulo: string; curto: string; rota: string }

/** Menu lateral da tela inicial, na ordem em que aparece. */
const ITENS: (ItemMenu & { modulo?: Modulo; acao?: Acao; soAdministrador?: boolean })[] = [
  { id: 'inicio', titulo: 'Início', curto: 'Início', rota: '/' },
  { id: 'alertas', titulo: 'Alertas', curto: 'Alertas', rota: '/alertas' },
  { id: 'aprovacoes', titulo: 'Orçamentos a aprovar', curto: 'Aprovar', rota: '/orcamentos/aprovar', modulo: 'orcamento', acao: 'aprovar' },
  { id: 'aprovacoes-pedidos', titulo: 'Pedidos a aprovar', curto: 'Pedidos', rota: '/pedidos/aprovar', modulo: 'pedidos', acao: 'aprovar' },
  { id: 'conversas', titulo: 'Conversas', curto: 'Conversas', rota: '/conversas' },
  { id: 'configuracoes', titulo: 'Configurações', curto: 'Ajustes', rota: '/configuracoes', modulo: 'configuracao_empresa' },
  { id: 'usuarios', titulo: 'Usuários', curto: 'Usuários', rota: '/usuarios', modulo: 'usuarios' },
  { id: 'perfis', titulo: 'Perfis', curto: 'Perfis', rota: '/usuarios/perfis', modulo: 'usuarios' },
  { id: 'obras', titulo: 'Cadastro de obras', curto: 'Obras', rota: '/obras', modulo: 'obras' },
  { id: 'documentos-empresa', titulo: 'Documentos da empresa', curto: 'Doc. empresa', rota: '/documentos/empresa', modulo: 'documentos_empresa' },
  { id: 'documentos-obras', titulo: 'Documentos de obras', curto: 'Doc. obras', rota: '/documentos/obras', modulo: 'tipos_documento' },
  { id: 'parceiros', titulo: 'Cadastro de parceiros', curto: 'Parceiros', rota: '/cadastros/pessoas', modulo: 'fornecedores' },
  { id: 'equipes', titulo: 'Equipes e profissionais', curto: 'Equipes', rota: '/cadastros/equipes', modulo: 'equipes' },
  { id: 'modelo-etapas', titulo: 'Modelo de etapas', curto: 'Modelo', rota: '/cadastros/modelo-etapas', soAdministrador: true },
  { id: 'sinapi', titulo: 'Tabela SINAPI', curto: 'SINAPI', rota: '/cadastros/sinapi', soAdministrador: true },
  { id: 'materiais', titulo: 'Lista de materiais', curto: 'Materiais', rota: '/cadastros/materiais', modulo: 'pedidos' },
  { id: 'atividades', titulo: 'Atividades de empreitada', curto: 'Atividades', rota: '/cadastros/atividades', modulo: 'pedidos' },
  { id: 'categorias-despesa', titulo: 'Categorias de despesa', curto: 'Categorias', rota: '/cadastros/categorias-despesa', soAdministrador: true },
  { id: 'despesas-empresa', titulo: 'Despesas da empresa', curto: 'Desp. empresa', rota: '/empresa/despesas', soAdministrador: true },
  { id: 'contas-a-pagar', titulo: 'Contas a pagar', curto: 'A pagar', rota: '/contas-a-pagar', soAdministrador: true },
  { id: 'resumo-empresa', titulo: 'Resumo da empresa', curto: 'Resumo', rota: '/empresa/resumo', soAdministrador: true },
]

export function itensDoMenu(base: BaseDados, usuario: Usuario, perfil: Perfil): ItemMenu[] {
  return ITENS
    .filter((item) => !item.soAdministrador || usuario.administradorGeral)
    .filter((item) => !item.modulo || pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, item.modulo, item.acao ?? 'ver'))
    .map(({ id, titulo, curto, rota }) => ({ id, titulo, curto, rota }))
}

/** Menu lateral de uma obra. Basta ver um dos módulos para o item aparecer. */
const ITENS_DA_OBRA: (Omit<ItemMenu, 'rota'> & { caminho: (obraId: string) => string; modulos: Modulo[]; soAdministrador?: boolean })[] = [
  { id: 'dados-obra', titulo: 'Dados da obra', curto: 'Dados', caminho: (id) => `/obras/${id}`, modulos: ['obras'] },
  { id: 'documentos-obra', titulo: 'Documentos da obra', curto: 'Documentos', caminho: (id) => `/andamento/${id}/documentos`, modulos: ['documentos_obra'] },
  { id: 'cronograma', titulo: 'Cronograma e etapas', curto: 'Cronograma', caminho: (id) => `/andamento/${id}/cronograma`, modulos: ['etapas'] },
  { id: 'diario', titulo: 'Diário de obra', curto: 'Diário', caminho: (id) => `/andamento/${id}/diario`, modulos: ['diario'] },
  { id: 'orcamento', titulo: 'Orçamentos', curto: 'Orçamentos', caminho: (id) => `/andamento/${id}/orcamento`, modulos: ['orcamento'] },
  { id: 'compras', titulo: 'Compras e estoque', curto: 'Compras', caminho: (id) => `/andamento/${id}/compras`, modulos: ['cotacoes', 'pedidos', 'nf_compra', 'recebimento', 'estoque'] },
  { id: 'notas', titulo: 'Notas e pedidos', curto: 'Notas', caminho: (id) => `/andamento/${id}/notas`, modulos: ['pedidos'] },
  { id: 'estoque', titulo: 'Estoque da obra', curto: 'Estoque', caminho: (id) => `/andamento/${id}/estoque`, modulos: ['pedidos'] },
  { id: 'comparativo', titulo: 'Orçado × realizado', curto: 'Realizado', caminho: (id) => `/andamento/${id}/comparativo`, modulos: ['orcamento'] },
  { id: 'maodeobra', titulo: 'Mão de obra e contratos', curto: 'Mão de obra', caminho: (id) => `/andamento/${id}/mao-de-obra`, modulos: ['pedidos'] },
  { id: 'equipe-tecnica', titulo: 'Equipe técnica', curto: 'Equipe', caminho: (id) => `/andamento/${id}/equipe`, modulos: ['pedidos'], soAdministrador: true },
  { id: 'pagamentos', titulo: 'Pagamentos e comprovantes', curto: 'Pagamentos', caminho: (id) => `/andamento/${id}/pagamentos`, modulos: ['pedidos'] },
  { id: 'valores', titulo: 'Despesas da obra', curto: 'Despesas', caminho: (id) => `/andamento/${id}/despesas`, modulos: ['pedidos'] },
  { id: 'resumo-despesas', titulo: 'Resumo de despesas', curto: 'Resumo', caminho: (id) => `/andamento/${id}/resumo`, modulos: ['pedidos'], soAdministrador: true },
  { id: 'materiais', titulo: 'Lista de materiais', curto: 'Materiais', caminho: () => '/cadastros/materiais', modulos: ['pedidos'] },
  { id: 'atividades', titulo: 'Atividades de empreitada', curto: 'Atividades', caminho: () => '/cadastros/atividades', modulos: ['pedidos'] },
  { id: 'categorias-despesa', titulo: 'Categorias de despesa', curto: 'Categorias', caminho: () => '/cadastros/categorias-despesa', modulos: ['pedidos'], soAdministrador: true },
]

export function itensDoMenuDaObra(base: BaseDados, usuario: Usuario, perfil: Perfil, obraId: string): ItemMenu[] {
  return ITENS_DA_OBRA
    .filter((item) => !item.soAdministrador || usuario.administradorGeral)
    .filter((item) => item.modulos.some((modulo) => pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, 'ver', { obraId })))
    .map(({ id, titulo, curto, caminho }) => ({ id, titulo, curto, rota: caminho(obraId) }))
}
