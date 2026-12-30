import type {
  Acao,
  BaseDados,
  CodigoPerfilSistema,
  Modulo,
  Obra,
  OverridePermissao,
  Perfil,
  Permissoes,
  RevogacaoDocumento,
  Usuario,
} from '@/domain/tipos'
import { ACOES, MODULOS } from '@/domain/tipos'

export function permissoesVazias(): Permissoes {
  const permissoes = {} as Permissoes
  for (const modulo of MODULOS) {
    permissoes[modulo] = { ver: false, lancar: false, aprovar: false, excluir: false }
  }
  return permissoes
}

export function completarPermissoes(parcial: Partial<Permissoes> | null | undefined): Permissoes {
  const cheias = permissoesVazias()
  if (!parcial) return cheias
  for (const modulo of MODULOS) {
    const atual = parcial[modulo]
    if (!atual) continue
    cheias[modulo] = {
      ver: Boolean(atual.ver),
      lancar: Boolean(atual.lancar),
      aprovar: Boolean(atual.aprovar),
      excluir: Boolean(atual.excluir),
    }
  }
  return cheias
}

export function permissoesTotais(): Permissoes {
  const permissoes = permissoesVazias()
  for (const modulo of MODULOS) {
    for (const acao of ACOES) permissoes[modulo][acao] = true
  }
  return permissoes
}

/**
 * Módulos com fluxo de aprovação. A matriz do perfil só mostra Aprovar nestes.
 * Nas próximas etapas, inclua o módulo aqui quando o botão de aprovar existir.
 */
export const MODULOS_COM_APROVACAO: readonly Modulo[] = ['usuarios', 'etapas', 'orcamento', 'pedidos', 'obra_concluida', 'empreendimento_finalizado']

/** Módulos sem exclusão. Unidades nunca saem do cadastro, então a matriz não oferece Excluir. */
export const MODULOS_SEM_EXCLUSAO: readonly Modulo[] = ['unidades']

/** Telas só de consulta: a matriz oferece apenas Ver. */
export const MODULOS_SO_DE_CONSULTA: readonly Modulo[] = ['notas_pedidos']

export function acoesDoModulo(modulo: Modulo): Acao[] {
  return ACOES.filter((acao) => {
    if (acao !== 'ver' && MODULOS_SO_DE_CONSULTA.includes(modulo)) return false
    if (acao === 'aprovar' && !MODULOS_COM_APROVACAO.includes(modulo)) return false
    if (acao === 'excluir' && MODULOS_SEM_EXCLUSAO.includes(modulo)) return false
    return true
  })
}

function conceder(permissoes: Permissoes, modulo: Modulo, ...acoes: Acao[]): void {
  for (const acao of acoes) permissoes[modulo][acao] = true
}

export function permissoesPadrao(codigo: CodigoPerfilSistema): Permissoes {
  if (codigo === 'admin') {
    const totais = permissoesTotais()
    totais.obra_concluida = { ver: false, lancar: false, aprovar: false, excluir: false }
    totais.empreendimento_finalizado = { ver: false, lancar: false, aprovar: false, excluir: false }
    return totais
  }
  const permissoes = permissoesVazias()
  conceder(permissoes, 'avisos', 'ver')
  if (codigo === 'financeiro') {
    conceder(permissoes, 'obras', 'ver')
    conceder(permissoes, 'contas_pagar', 'ver', 'lancar')
    conceder(permissoes, 'contas_receber', 'ver', 'lancar')
    conceder(permissoes, 'contas_empresa', 'ver')
  }
  if (codigo === 'engenheiro') {
    conceder(permissoes, 'obras', 'ver', 'lancar')
    // O engenheiro conclui as obras em que atua; o app só deixa com todas as etapas em 100%.
    conceder(permissoes, 'obra_concluida', 'ver', 'aprovar')
    conceder(permissoes, 'unidades', 'ver')
    conceder(permissoes, 'documentos_obra', 'ver', 'lancar')
    // Sem 'dados_bancarios': informa o Pix só no cadastro novo, e não vê nem altera o que já está gravado.
    conceder(permissoes, 'fornecedores', 'ver', 'lancar')
    conceder(permissoes, 'etapas', 'ver')
    conceder(permissoes, 'avanco', 'ver', 'lancar')
    conceder(permissoes, 'diario', 'ver', 'lancar')
    conceder(permissoes, 'orcamento', 'ver', 'lancar')
    conceder(permissoes, 'cotacoes', 'ver', 'lancar')
    conceder(permissoes, 'pedidos', 'ver', 'lancar')
    conceder(permissoes, 'nf_compra', 'ver', 'lancar')
    conceder(permissoes, 'recebimento', 'ver', 'lancar')
    conceder(permissoes, 'notas_pedidos', 'ver')
    conceder(permissoes, 'estoque', 'ver', 'lancar')
    conceder(permissoes, 'empreitadas', 'ver', 'lancar')
    conceder(permissoes, 'pagamento_compra', 'ver')
    conceder(permissoes, 'vendas', 'ver')
    conceder(permissoes, 'despesas', 'ver')
    // Custo/m² do engenheiro, na etapa 6, depende de orcamento.ver. Preço e margem não entram.
  }
  if (codigo === 'encarregado') {
    conceder(permissoes, 'obras', 'ver')
    conceder(permissoes, 'etapas', 'ver')
    conceder(permissoes, 'diario', 'ver')
    // Não tem 'pedidos': essa permissão também abre empreitadas, despesas e pagamentos. Para dar entrada nos pedidos basta o recebimento. A tela de notas e pedidos recebidos fica desligada.
    conceder(permissoes, 'nf_compra', 'ver', 'lancar')
    conceder(permissoes, 'recebimento', 'ver', 'lancar')
    // Só consulta o estoque.
    conceder(permissoes, 'estoque', 'ver')
  }
  return permissoes
}

export type ContextoDocumento = {
  obraId?: string | null
  tipoDocumentoId?: string | null
}

function ehMaster(usuario: Usuario): boolean {
  return usuario.administradorGeral
}

function overrideEfetivo(overrides: OverridePermissao[], usuarioId: string, modulo: Modulo, acao: Acao): boolean | null {
  const doUsuario = overrides.filter((item) => item.usuarioId === usuarioId && item.modulo === modulo && item.acao === acao)
  if (doUsuario.some((item) => item.efeito === 'revogar')) return false
  if (doUsuario.some((item) => item.efeito === 'conceder')) return true
  return null
}

function revogacaoAplica(regra: RevogacaoDocumento, contexto?: ContextoDocumento): boolean {
  if (regra.escopo === 'geral') return true
  if (!contexto) return false
  if (regra.escopo === 'obra') return Boolean(contexto.obraId) && regra.obraId === contexto.obraId
  return Boolean(contexto.tipoDocumentoId) && regra.tipoDocumentoId === contexto.tipoDocumentoId
}

/**
 * Revogações de documento só tiram ver ou incluir. Várias regras do mesmo alvo se somam:
 * a mais específica não devolve o que uma mais ampla já tirou.
 */
function aplicarRevogacao(
  permitido: boolean,
  usuario: Usuario,
  revogacoes: RevogacaoDocumento[],
  modulo: Modulo,
  acao: Acao,
  contexto?: ContextoDocumento,
): boolean {
  if (modulo !== 'documentos_obra') return permitido
  if (acao !== 'ver' && acao !== 'lancar') return permitido
  const regras = revogacoes.filter((regra) => {
    const alvo = regra.alvoTipo === 'usuario' ? regra.alvoId === usuario.id : regra.alvoId === usuario.perfilId
    return alvo && revogacaoAplica(regra, contexto)
  })
  let resultado = permitido
  for (const regra of regras) {
    if (acao === 'ver' && !regra.podeVer) resultado = false
    if (acao === 'lancar' && !regra.podeIncluir) resultado = false
  }
  return resultado
}

export function pode(
  usuario: Usuario,
  perfil: Perfil,
  overrides: OverridePermissao[],
  revogacoes: RevogacaoDocumento[],
  modulo: Modulo,
  acao: Acao,
  contexto?: ContextoDocumento,
): boolean {
  if (usuario.administradorGeral) return true
  if (!usuario.ativo || usuario.bloqueado) return false
  const override = overrideEfetivo(overrides, usuario.id, modulo, acao)
  const base = override ?? perfil.permissoes[modulo][acao]
  return aplicarRevogacao(base, usuario, revogacoes, modulo, acao, contexto)
}

export type CategoriaId =
  | 'avisos'
  | 'obras'
  | 'documentos'
  | 'compras'
  | 'financeiro'
  | 'vendas'
  | 'contratos'
  | 'relatorios'
  | 'cadastros'
  | 'usuarios'
  | 'configuracoes'

export type CategoriaInicio = {
  id: CategoriaId
  titulo: string
  descricao: string
  requisitos: { modulo: Modulo; acao: Acao }[]
  etapa: number
  disponivel: boolean
}

export const CATEGORIAS: CategoriaInicio[] = [
  {
    id: 'avisos',
    titulo: 'Avisos',
    descricao: 'Central de avisos.',
    requisitos: [{ modulo: 'avisos', acao: 'ver' }],
    etapa: 6,
    disponivel: false,
  },
  {
    id: 'obras',
    titulo: 'Cadastro de obras',
    descricao: 'Cadastrar e editar obras, ficha, status e unidades.',
    requisitos: [{ modulo: 'obras', acao: 'ver' }],
    etapa: 1,
    disponivel: true,
  },
  {
    id: 'documentos',
    titulo: 'Documentos',
    descricao: 'Documentos da empresa e da obra, com revisão vigente.',
    requisitos: [
      { modulo: 'documentos_empresa', acao: 'ver' },
      { modulo: 'documentos_obra', acao: 'ver' },
    ],
    etapa: 1,
    disponivel: true,
  },
  {
    id: 'compras',
    titulo: 'Compras e estoque',
    descricao: 'Cotações, pedidos, NF, recebimento e estoque.',
    requisitos: [
      { modulo: 'cotacoes', acao: 'ver' },
      { modulo: 'pedidos', acao: 'ver' },
      { modulo: 'recebimento', acao: 'ver' },
      { modulo: 'recebimento', acao: 'lancar' },
      { modulo: 'estoque', acao: 'ver' },
    ],
    etapa: 3,
    disponivel: false,
  },
  {
    id: 'financeiro',
    titulo: 'Financeiro',
    descricao: 'Pagamentos, despesas, desembolso e orçado x realizado.',
    requisitos: [
      { modulo: 'despesas', acao: 'ver' },
      { modulo: 'pagamento_compra', acao: 'ver' },
      { modulo: 'orcamento', acao: 'ver' },
    ],
    etapa: 4,
    disponivel: false,
  },
  {
    id: 'vendas',
    titulo: 'Vendas',
    descricao: 'Unidades, negociações, funil, comissão e ITBI.',
    requisitos: [{ modulo: 'vendas', acao: 'ver' }],
    etapa: 5,
    disponivel: false,
  },
  {
    id: 'contratos',
    titulo: 'Contratos',
    descricao: 'Central de contratos.',
    requisitos: [{ modulo: 'contratos', acao: 'ver' }],
    etapa: 4,
    disponivel: false,
  },
  {
    id: 'relatorios',
    titulo: 'Relatórios',
    descricao: 'Fechamento, comparativo e ranking de parceiros.',
    requisitos: [
      { modulo: 'fechamento', acao: 'ver' },
      { modulo: 'ranking', acao: 'ver' },
    ],
    etapa: 6,
    disponivel: false,
  },
  {
    id: 'cadastros',
    titulo: 'Cadastro de parceiros',
    descricao: 'Parceiros da construtora.',
    requisitos: [
      { modulo: 'fornecedores', acao: 'ver' },
      { modulo: 'tipos_documento', acao: 'ver' },
    ],
    etapa: 1,
    disponivel: true,
  },
  {
    id: 'usuarios',
    titulo: 'Usuários',
    descricao: 'Pessoas, perfis e permissões.',
    requisitos: [{ modulo: 'usuarios', acao: 'ver' }],
    etapa: 1,
    disponivel: true,
  },
  {
    id: 'configuracoes',
    titulo: 'Configurações',
    descricao: 'Logo da empresa, no cabeçalho e no login.',
    requisitos: [{ modulo: 'configuracao_empresa', acao: 'ver' }],
    etapa: 1,
    disponivel: true,
  },
]

export function categoriasVisiveis(
  usuario: Usuario,
  perfil: Perfil,
  overrides: OverridePermissao[],
  revogacoes: RevogacaoDocumento[],
): CategoriaInicio[] {
  return CATEGORIAS.filter((categoria) => categoria.disponivel).filter((categoria) =>
    categoria.requisitos.some((requisito) =>
      pode(usuario, perfil, overrides, revogacoes, requisito.modulo, requisito.acao),
    ),
  )
}

/** O usuário atua na obra por estar na equipe ou por ser o parceiro escolhido como engenheiro dela. */
export function usuarioAtuaNaObra(base: Pick<BaseDados, 'obras' | 'pessoas'>, usuario: Usuario, obraId: string): boolean {
  if (usuario.obraIds.includes(obraId)) return true
  const engenheiroId = base.obras.find((obra) => obra.id === obraId)?.engenheiroId
  if (!engenheiroId) return false
  return base.pessoas.some((pessoa) => pessoa.id === engenheiroId && pessoa.usuarioId === usuario.id)
}

export function obrasVisiveis(base: BaseDados, usuario: Usuario, perfil: Perfil): Obra[] {
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'obras', 'ver')) return []
  if (ehMaster(usuario) || perfil.codigo === 'financeiro') return base.obras
  return base.obras.filter((obra) => usuarioAtuaNaObra(base, usuario, obra.id))
}

export function podeEncerrarObra(usuario: Usuario, perfil: Perfil, base: BaseDados, obraId: string, qual: 'obra_concluida' | 'empreendimento_finalizado'): boolean {
  if (!obrasVisiveis(base, usuario, perfil).some((obra) => obra.id === obraId)) return false
  if (ehMaster(usuario)) return true
  return pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, qual, 'aprovar')
}

export function podeCriarObra(usuario: Usuario, perfil: Perfil, base: BaseDados): boolean {
  if (ehMaster(usuario)) return true
  // No perfil de sistema, "lançar" é editar a ficha, não abrir obra nova.
  if (perfil.codigo === 'engenheiro') return false
  return pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'obras', 'lancar')
}

export function podeEditarObra(base: BaseDados, usuario: Usuario, perfil: Perfil, obraId: string): boolean {
  if (!pode(usuario, perfil, base.overridesPermissao, base.revogacoesDocumento, 'obras', 'lancar')) return false
  if (ehMaster(usuario)) return true
  return usuarioAtuaNaObra(base, usuario, obraId)
}

export function contarAvisosNaoLidos(): number {
  // A central e os avisos já definidos entram na etapa 6. Até lá a contagem é zero.
  return 0
}
