import { alertasDoUsuario } from '@/domain/alertas'
import { naoLidasDaObra } from '@/domain/conversas'
import { hojeLocal } from '@/telas/hoje'
import { pode } from '@/domain/permissoes'
import type { Acao, BaseDados, Modulo, Perfil, Usuario } from '@/domain/tipos'

export type IconeMenu = 'inicio' | 'alertas' | 'conversas' | 'configuracoes' | 'usuarios' | 'perfis' | 'obras' | 'documentos-empresa' | 'documentos-obras' | 'parceiros' | 'equipes' | 'modelo-etapas' | 'sinapi' | 'aprovacoes' | 'aprovacoes-pedidos' | 'materiais' | 'tipos-material' | 'materiais-por-tipo' | 'estoque' | 'comparativo' | 'notas' | 'maodeobra' | 'pagamentos' | 'atividades' | 'categorias-despesa' | 'condicoes-pagamento' | 'contas-recorrentes' | 'despesas-empresa' | 'contas-a-pagar' | 'contas-a-receber' | 'fluxo' | 'resultado' | 'custo' | 'vendas' | 'empresas' | 'config-vendas' | 'documentos-vendas'
  | 'dados-obra' | 'documentos-obra' | 'cronograma' | 'diario' | 'orcamento' | 'compras' | 'empreitadas' | 'valores' | 'equipe-tecnica' | 'pos-obra'

/** `grupo` é o título da seção em que o item aparece. Sem grupo, o item fica solto, sempre visível. */
export type ItemMenu = { id: IconeMenu; titulo: string; curto: string; rota: string; grupo?: string; /** Número mostrado sobre o ícone. */ contagem?: number }

/** Menu lateral da tela inicial, na ordem em que aparece. */
const ITENS: (ItemMenu & { modulo?: Modulo; acao?: Acao; soAdministrador?: boolean; /** Só o dono do aplicativo. */ soDono?: boolean })[] = [
  { id: 'inicio', titulo: 'Início', curto: 'Início', rota: '/' },
  { id: 'alertas', titulo: 'Alertas', curto: 'Alertas', rota: '/alertas' },
  { id: 'conversas', titulo: 'Conversas', curto: 'Conversas', rota: '/conversas' },
  { id: 'aprovacoes', titulo: 'Orçamentos a aprovar', curto: 'Aprovar', grupo: 'Aprovações', rota: '/orcamentos/aprovar', modulo: 'orcamento', acao: 'aprovar' },
  { id: 'aprovacoes-pedidos', titulo: 'Pedidos a aprovar', curto: 'Pedidos', grupo: 'Aprovações', rota: '/pedidos/aprovar', modulo: 'pedidos', acao: 'aprovar' },
  { id: 'contas-a-pagar', titulo: 'Contas a pagar', curto: 'A pagar', grupo: 'Financeiro', rota: '/contas-a-pagar', soAdministrador: true },
  { id: 'contas-a-receber', titulo: 'Contas a receber', curto: 'A receber', grupo: 'Financeiro', rota: '/contas-a-receber', soAdministrador: true },
  { id: 'fluxo', titulo: 'Fluxo de caixa', curto: 'Fluxo', grupo: 'Financeiro', rota: '/a-pagar-e-a-receber', soAdministrador: true },
  { id: 'resultado', titulo: 'Resultado das obras', curto: 'Resultado', grupo: 'Financeiro', rota: '/resultado-das-obras', soAdministrador: true },
  { id: 'despesas-empresa', titulo: 'Despesas administrativas', curto: 'Desp. adm.', grupo: 'Financeiro', rota: '/empresa/despesas', soAdministrador: true },
  { id: 'categorias-despesa', titulo: 'Categorias de despesa', curto: 'Categorias', grupo: 'Financeiro', rota: '/cadastros/categorias-despesa', soAdministrador: true },
  { id: 'condicoes-pagamento', titulo: 'Condições de pagamento', curto: 'Condições', grupo: 'Financeiro', rota: '/cadastros/condicoes-pagamento', soAdministrador: true },
  { id: 'empresas', titulo: 'Empresas e contas', curto: 'Empresas', grupo: 'Financeiro', rota: '/cadastros/empresas', soAdministrador: true },
  { id: 'config-vendas', titulo: 'Configurações de vendas', curto: 'Cfg. vendas', grupo: 'Financeiro', rota: '/cadastros/vendas', soAdministrador: true },
  { id: 'obras', titulo: 'Cadastro de obras', curto: 'Obras', grupo: 'Cadastros', rota: '/obras', modulo: 'obras', acao: 'lancar' },
  { id: 'parceiros', titulo: 'Cadastro de parceiros', curto: 'Parceiros', grupo: 'Cadastros', rota: '/cadastros/pessoas', modulo: 'fornecedores' },
  { id: 'equipes', titulo: 'Equipes e profissionais', curto: 'Equipes', grupo: 'Cadastros', rota: '/cadastros/equipes', modulo: 'equipes' },
  { id: 'materiais', titulo: 'Lista de materiais', curto: 'Materiais', grupo: 'Cadastros', rota: '/cadastros/materiais', modulo: 'pedidos' },
  { id: 'tipos-material', titulo: 'Tipos de material', curto: 'Tipos', grupo: 'Cadastros', rota: '/cadastros/tipos-material', modulo: 'pedidos', acao: 'aprovar' },
  { id: 'atividades', titulo: 'Atividades de empreitada', curto: 'Atividades', grupo: 'Cadastros', rota: '/cadastros/atividades', modulo: 'pedidos' },
  { id: 'modelo-etapas', titulo: 'Modelo de etapas', curto: 'Modelo', grupo: 'Cadastros', rota: '/cadastros/modelo-etapas', soAdministrador: true },
  { id: 'sinapi', titulo: 'Tabela SINAPI', curto: 'SINAPI', grupo: 'Cadastros', rota: '/cadastros/sinapi', soAdministrador: true, soDono: true },
  { id: 'documentos-empresa', titulo: 'Documentos da empresa', curto: 'Doc. empresa', grupo: 'Documentos', rota: '/documentos/empresa', modulo: 'documentos_empresa' },
  { id: 'usuarios', titulo: 'Usuários', curto: 'Usuários', grupo: 'Administração', rota: '/usuarios', modulo: 'usuarios' },
  { id: 'perfis', titulo: 'Perfis', curto: 'Perfis', grupo: 'Administração', rota: '/usuarios/perfis', modulo: 'usuarios' },
  { id: 'configuracoes', titulo: 'Configurações de tela', curto: 'Ajustes', grupo: 'Administração', rota: '/configuracoes', modulo: 'configuracao_empresa' },
]

export function itensDoMenu(base: BaseDados, usuario: Usuario, perfil: Perfil, dono = false): ItemMenu[] {
  return ITENS
    .filter((item) => !item.soDono || dono)
    .filter((item) => !item.soAdministrador || usuario.administradorGeral)
    .filter((item) => !item.modulo || pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, item.modulo, item.acao ?? 'ver'))
    .map(({ id, titulo, curto, rota, grupo }) => ({ id, titulo, curto, rota, grupo }))
}

/** Menu lateral de uma obra. Basta ver um dos módulos para o item aparecer. */
const ITENS_DA_OBRA: (Omit<ItemMenu, 'rota'> & { caminho: (obraId: string) => string; modulos: Modulo[]; /** A ação que o módulo precisa dar (ver, por padrão). */ acao?: Acao; soAdministrador?: boolean; /** Só aparece quando a obra está concluída. */ soConcluida?: boolean })[] = [
  { id: 'dados-obra', titulo: 'Dados da obra', curto: 'Dados', grupo: 'Obra', caminho: (id) => `/obras/${id}`, modulos: ['obras'], acao: 'lancar' },
  { id: 'documentos-obra', titulo: 'Documentos da obra', curto: 'Documentos', grupo: 'Obra', caminho: (id) => `/andamento/${id}/documentos`, modulos: ['documentos_obra'] },
  { id: 'cronograma', titulo: 'Cronograma e etapas', curto: 'Cronograma', grupo: 'Obra', caminho: (id) => `/andamento/${id}/cronograma`, modulos: ['etapas'] },
  { id: 'diario', titulo: 'Diário de obra', curto: 'Diário', grupo: 'Obra', caminho: (id) => `/andamento/${id}/diario`, modulos: ['diario'] },
  { id: 'pos-obra', titulo: 'Diário de pós-obra', curto: 'Pós-obra', grupo: 'Pós-obra', caminho: (id) => `/andamento/${id}/pos-obra`, modulos: ['diario'], soConcluida: true },
  { id: 'orcamento', titulo: 'Orçamentos', curto: 'Orçamentos', grupo: 'Orçamento', caminho: (id) => `/andamento/${id}/orcamento`, modulos: ['orcamento'] },
  { id: 'comparativo', titulo: 'Orçado × realizado', curto: 'Realizado', grupo: 'Orçamento', caminho: (id) => `/andamento/${id}/comparativo`, modulos: ['orcamento'] },
  { id: 'vendas', titulo: 'Vendas da obra', curto: 'Vendas', grupo: 'Vendas', caminho: (id) => `/andamento/${id}/vendas`, modulos: ['vendas'] },
  { id: 'documentos-vendas', titulo: 'Documentos de vendas', curto: 'Docs. vendas', grupo: 'Vendas', caminho: (id) => `/andamento/${id}/vendas/documentos`, modulos: ['vendas'] },
  { id: 'compras', titulo: 'Pedidos de compra', curto: 'Pedidos', grupo: 'Compras e estoque', caminho: (id) => `/andamento/${id}/compras`, modulos: ['cotacoes', 'pedidos', 'nf_compra', 'recebimento', 'estoque'] },
  { id: 'notas', titulo: 'Notas e pedidos recebidos', curto: 'Notas', grupo: 'Compras e estoque', caminho: (id) => `/andamento/${id}/notas`, modulos: ['pedidos', 'recebimento'] },
  { id: 'estoque', titulo: 'Estoque da obra', curto: 'Estoque', grupo: 'Compras e estoque', caminho: (id) => `/andamento/${id}/estoque`, modulos: ['pedidos', 'estoque'] },
  { id: 'materiais-por-tipo', titulo: 'Materiais por tipo', curto: 'Por tipo', grupo: 'Compras e estoque', caminho: (id) => `/andamento/${id}/materiais-por-tipo`, modulos: ['pedidos'], soAdministrador: true },
  { id: 'maodeobra', titulo: 'Empreitadas', curto: 'Empreitadas', grupo: 'Mão de obra', caminho: (id) => `/andamento/${id}/mao-de-obra`, modulos: ['pedidos'] },
  { id: 'equipe-tecnica', titulo: 'Equipe técnica', curto: 'Equipe', grupo: 'Mão de obra', caminho: (id) => `/andamento/${id}/equipe`, modulos: ['pedidos'], soAdministrador: true },
  { id: 'valores', titulo: 'Despesas da obra', curto: 'Despesas', grupo: 'Financeiro', caminho: (id) => `/andamento/${id}/despesas`, modulos: ['pedidos'] },
  { id: 'pagamentos', titulo: 'Pagamentos e comprovantes', curto: 'Pagamentos', grupo: 'Financeiro', caminho: (id) => `/andamento/${id}/pagamentos`, modulos: ['pedidos'] },
  { id: 'custo', titulo: 'Custo da obra', curto: 'Custo', grupo: 'Financeiro', caminho: (id) => `/andamento/${id}/custo`, modulos: ['pedidos'], soAdministrador: true },
  { id: 'materiais', titulo: 'Lista de materiais', curto: 'Materiais', grupo: 'Cadastros', caminho: () => '/cadastros/materiais', modulos: ['pedidos'] },
  { id: 'tipos-material', titulo: 'Tipos de material', curto: 'Tipos', grupo: 'Cadastros', caminho: () => '/cadastros/tipos-material', modulos: ['pedidos'], acao: 'aprovar' },
  { id: 'atividades', titulo: 'Atividades de empreitada', curto: 'Atividades', grupo: 'Cadastros', caminho: () => '/cadastros/atividades', modulos: ['pedidos'] },
  { id: 'categorias-despesa', titulo: 'Categorias de despesa', curto: 'Categorias', grupo: 'Cadastros', caminho: () => '/cadastros/categorias-despesa', modulos: ['pedidos'], soAdministrador: true },
  { id: 'condicoes-pagamento', titulo: 'Condições de pagamento', curto: 'Condições', grupo: 'Cadastros', caminho: () => '/cadastros/condicoes-pagamento', modulos: ['pedidos'], soAdministrador: true },
]

export function itensDoMenuDaObra(base: BaseDados, usuario: Usuario, perfil: Perfil, obraId: string): ItemMenu[] {
  const obra = base.obras.find((item) => item.id === obraId)
  const concluida = Boolean(obra && (obra.status === 'OBRA CONCLUÍDA' || obra.status === 'EMPREENDIMENTO FINALIZADO'))
  const itens: ItemMenu[] = ITENS_DA_OBRA
    .filter((item) => !item.soConcluida || concluida)
    .filter((item) => !item.soAdministrador || usuario.administradorGeral)
    .filter((item) => item.modulos.length === 0 || item.modulos.some((modulo) => pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, modulo, item.acao ?? 'ver', { obraId })))
    .map(({ id, titulo, curto, caminho, grupo }) => ({ id, titulo, curto, rota: caminho(obraId), grupo }))
  // A casinha no topo leva à página inicial de qualquer tela da obra.
  // Alertas e conversas ficam soltos no alto, como na tela inicial, para o número estar sempre à vista.
  return [
    { id: 'inicio', titulo: 'Início', curto: 'Início', rota: '/' },
    { id: 'alertas', titulo: 'Alertas', curto: 'Alertas', rota: '/alertas', contagem: alertasDoUsuario(base, usuario, perfil, hojeLocal()).length },
    { id: 'conversas', titulo: 'Conversas da obra', curto: 'Conversas', rota: `/andamento/${obraId}/conversas`, contagem: naoLidasDaObra(base, usuario.id, obraId) },
    ...itens,
  ]
}
