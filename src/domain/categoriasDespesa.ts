import { chaveDaAtividade } from '@/domain/atividades'
import type { Resultado } from '@/domain/operacoes'
import type { BaseDados, CategoriaDespesa, GrupoDespesa, UsoGrupoDespesa } from '@/domain/tipos'

/**
 * Grupos e categorias de despesa: cadastro do aplicativo, igual para todas as obras e para a empresa. Só o administrador cria, renomeia,
 * move, inativa e exclui. Toda despesa lançada tem categoria; é isso que permite o resumo e o relatório do empreendimento.
 */

export const SO_ADMIN_CATEGORIAS = 'Só o administrador cadastra ou altera grupos e categorias de despesa.'

export const ROTULO_USO_GRUPO: Record<UsoGrupoDespesa, string> = { obra: 'Obra', empresa: 'Empresa', ambos: 'Obra e empresa' }

export function podeGerirCategorias(base: BaseDados, usuarioId: string): boolean {
  return Boolean(base.usuarios.find((item) => item.id === usuarioId)?.administradorGeral)
}

export const gruposOrdenados = (base: Pick<BaseDados, 'gruposDespesa'>): GrupoDespesa[] =>
  [...base.gruposDespesa].sort((a, b) => Number(Boolean(a.inativo)) - Number(Boolean(b.inativo)) || a.nome.localeCompare(b.nome, 'pt-BR'))

export const categoriasDoGrupo = (base: Pick<BaseDados, 'categoriasDespesa'>, grupoId: string): CategoriaDespesa[] =>
  base.categoriasDespesa.filter((item) => item.grupoId === grupoId).sort((a, b) => Number(Boolean(a.inativo)) - Number(Boolean(b.inativo)) || a.nome.localeCompare(b.nome, 'pt-BR'))

/** Grupos com categoria automática (compra de materiais, mão de obra) não mudam de uso nem se inativam. */
export const grupoTemCategoriaAutomatica = (base: BaseDados, grupoId: string): boolean => base.categoriasDespesa.some((item) => item.grupoId === grupoId && item.automatica)

/** Categorias que o lançamento de despesa pode escolher, num lugar (obra ou empresa): só as ativas, de grupos ativos e que não são automáticas. */
export function categoriasParaLancar(base: BaseDados, onde: 'obra' | 'empresa'): { grupo: GrupoDespesa; categoria: CategoriaDespesa }[] {
  const lista: { grupo: GrupoDespesa; categoria: CategoriaDespesa }[] = []
  for (const grupo of gruposOrdenados(base)) {
    if (grupo.inativo || (grupo.uso !== 'ambos' && grupo.uso !== onde)) continue
    for (const categoria of categoriasDoGrupo(base, grupo.id)) if (!categoria.inativo && !categoria.automatica) lista.push({ grupo, categoria })
  }
  return lista
}

/** Quantas despesas lançadas usam a categoria. */
export const usoDaCategoria = (base: BaseDados, categoriaId: string): number => base.despesas.filter((item) => item.categoriaId === categoriaId).length

export function salvarGrupo(base: BaseDados, autorId: string, entrada: { id?: string | null; nome: string; uso: UsoGrupoDespesa }, novoId: () => string): Resultado {
  if (!podeGerirCategorias(base, autorId)) return { ok: false, erro: SO_ADMIN_CATEGORIAS }
  const nome = entrada.nome.trim().replace(/\s+/g, ' ')
  if (!nome) return { ok: false, erro: 'Informe o nome do grupo.', erros: { nome: 'Informe o nome.' } }
  if (!['obra', 'empresa', 'ambos'].includes(entrada.uso)) return { ok: false, erro: 'Escolha onde o grupo se usa.', erros: { uso: 'Escolha uma opção.' } }
  if (base.gruposDespesa.some((item) => item.id !== entrada.id && chaveDaAtividade(item.nome) === chaveDaAtividade(nome))) return { ok: false, erro: 'Já existe um grupo com este nome.', erros: { nome: 'Já está na lista.' } }
  const existente = entrada.id ? base.gruposDespesa.find((item) => item.id === entrada.id) : null
  if (entrada.id && !existente) return { ok: false, erro: 'Grupo não encontrado.' }
  if (existente && existente.uso !== entrada.uso && grupoTemCategoriaAutomatica(base, existente.id)) {
    return { ok: false, erro: 'Este grupo tem categorias que vêm sozinhas dos pedidos e dos contratos: o lugar onde ele se usa não muda.', erros: { uso: 'Não muda.' } }
  }
  if (existente && existente.uso !== entrada.uso) {
    const categoriasDele = new Set(base.categoriasDespesa.filter((item) => item.grupoId === existente.id).map((item) => item.id))
    const emUso = base.despesas.filter((item) => categoriasDele.has(item.categoriaId))
    if (emUso.some((item) => item.obraId && entrada.uso === 'empresa') || emUso.some((item) => !item.obraId && entrada.uso === 'obra')) {
      return { ok: false, erro: 'Já há despesas lançadas com as categorias deste grupo no lugar que você quer tirar. Crie outro grupo ou mantenha onde ele se usa.', erros: { uso: 'Em uso.' } }
    }
  }
  const grupo: GrupoDespesa = { id: existente?.id ?? novoId(), nome, uso: entrada.uso, ...(existente?.inativo ? { inativo: true } : {}) }
  const gruposDespesa = existente ? base.gruposDespesa.map((item) => (item.id === grupo.id ? grupo : item)) : [...base.gruposDespesa, grupo]
  return { ok: true, id: grupo.id, base: { ...base, gruposDespesa } }
}

export function definirGrupoAtivo(base: BaseDados, autorId: string, grupoId: string, ativo: boolean): Resultado {
  if (!podeGerirCategorias(base, autorId)) return { ok: false, erro: SO_ADMIN_CATEGORIAS }
  if (!base.gruposDespesa.some((item) => item.id === grupoId)) return { ok: false, erro: 'Grupo não encontrado.' }
  if (!ativo) {
    if (grupoTemCategoriaAutomatica(base, grupoId)) return { ok: false, erro: 'Este grupo tem categorias que vêm sozinhas dos pedidos e dos contratos: ele não se inativa.' }
    if (base.categoriasDespesa.some((item) => item.grupoId === grupoId && !item.inativo)) return { ok: false, erro: 'Inative ou mude de grupo as categorias deste grupo antes de inativá-lo.' }
  }
  const gruposDespesa = base.gruposDespesa.map((item) => {
    if (item.id !== grupoId) return item
    const { inativo: _antigo, ...resto } = item
    return ativo ? resto : { ...resto, inativo: true }
  })
  return { ok: true, id: grupoId, base: { ...base, gruposDespesa } }
}

export function excluirGrupo(base: BaseDados, autorId: string, grupoId: string): Resultado {
  if (!podeGerirCategorias(base, autorId)) return { ok: false, erro: SO_ADMIN_CATEGORIAS }
  if (!base.gruposDespesa.some((item) => item.id === grupoId)) return { ok: false, erro: 'Grupo não encontrado.' }
  if (base.categoriasDespesa.some((item) => item.grupoId === grupoId)) return { ok: false, erro: 'Este grupo tem categorias. Exclua ou mude as categorias de grupo antes, ou apenas inative o grupo.' }
  return { ok: true, base: { ...base, gruposDespesa: base.gruposDespesa.filter((item) => item.id !== grupoId) } }
}

export function salvarCategoria(base: BaseDados, autorId: string, entrada: { id?: string | null; grupoId: string; nome: string }, novoId: () => string): Resultado {
  if (!podeGerirCategorias(base, autorId)) return { ok: false, erro: SO_ADMIN_CATEGORIAS }
  const nome = entrada.nome.trim().replace(/\s+/g, ' ')
  if (!nome) return { ok: false, erro: 'Informe o nome da categoria.', erros: { nome: 'Informe o nome.' } }
  const grupo = base.gruposDespesa.find((item) => item.id === entrada.grupoId)
  if (!grupo) return { ok: false, erro: 'Escolha o grupo da categoria.', erros: { grupoId: 'Escolha o grupo.' } }
  const existente = entrada.id ? base.categoriasDespesa.find((item) => item.id === entrada.id) : null
  if (entrada.id && !existente) return { ok: false, erro: 'Categoria não encontrada.' }
  if (existente?.automatica) return { ok: false, erro: 'Esta categoria vem sozinha dos pedidos e dos contratos: não se edita.' }
  if (grupo.inativo && grupo.id !== existente?.grupoId) return { ok: false, erro: 'Este grupo está inativo. Escolha outro ou reative o grupo.', erros: { grupoId: 'Grupo inativo.' } }
  if (base.categoriasDespesa.some((item) => item.id !== entrada.id && item.grupoId === grupo.id && chaveDaAtividade(item.nome) === chaveDaAtividade(nome))) {
    return { ok: false, erro: 'Já existe uma categoria com este nome neste grupo.', erros: { nome: 'Já está na lista.' } }
  }
  const categoria: CategoriaDespesa = { id: existente?.id ?? novoId(), grupoId: grupo.id, nome, ...(existente?.inativo ? { inativo: true } : {}) }
  const categoriasDespesa = existente ? base.categoriasDespesa.map((item) => (item.id === categoria.id ? categoria : item)) : [...base.categoriasDespesa, categoria]
  return { ok: true, id: categoria.id, base: { ...base, categoriasDespesa } }
}

export function definirCategoriaAtiva(base: BaseDados, autorId: string, categoriaId: string, ativa: boolean): Resultado {
  if (!podeGerirCategorias(base, autorId)) return { ok: false, erro: SO_ADMIN_CATEGORIAS }
  const categoria = base.categoriasDespesa.find((item) => item.id === categoriaId)
  if (!categoria) return { ok: false, erro: 'Categoria não encontrada.' }
  if (categoria.automatica) return { ok: false, erro: 'Esta categoria vem sozinha dos pedidos e dos contratos: não se inativa.' }
  if (ativa && base.gruposDespesa.find((item) => item.id === categoria.grupoId)?.inativo) return { ok: false, erro: 'O grupo desta categoria está inativo. Reative o grupo antes.' }
  const categoriasDespesa = base.categoriasDespesa.map((item) => {
    if (item.id !== categoriaId) return item
    const { inativo: _antigo, ...resto } = item
    return ativa ? resto : { ...resto, inativo: true }
  })
  return { ok: true, id: categoriaId, base: { ...base, categoriasDespesa } }
}

/** Só se exclui categoria que nunca foi usada. */
export function excluirCategoria(base: BaseDados, autorId: string, categoriaId: string): Resultado {
  if (!podeGerirCategorias(base, autorId)) return { ok: false, erro: SO_ADMIN_CATEGORIAS }
  const categoria = base.categoriasDespesa.find((item) => item.id === categoriaId)
  if (!categoria) return { ok: false, erro: 'Categoria não encontrada.' }
  if (categoria.automatica) return { ok: false, erro: 'Esta categoria vem sozinha dos pedidos e dos contratos: não se exclui.' }
  if (usoDaCategoria(base, categoriaId) > 0) return { ok: false, erro: 'Esta categoria já tem despesas lançadas. Inative em vez de excluir.' }
  return { ok: true, base: { ...base, categoriasDespesa: base.categoriasDespesa.filter((item) => item.id !== categoriaId) } }
}

/** Grupos e categorias do módulo de vendas e do terreno. Quem quiser outros nomes edita depois: aqui só se acrescenta o que falta. */
export const GRUPOS_DE_VENDA: { nome: string; categorias: string[] }[] = [
  { nome: 'Custos de vendas', categorias: ['Comissão do corretor', 'ITBI da venda', 'Cartório da venda', 'Vistoria e laudo da Caixa', 'Produto da Caixa', 'Seguro da Caixa', 'Outras taxas da Caixa'] },
  { nome: 'Terreno', categorias: ['Valor do terreno', 'ITBI do terreno', 'Cartório do terreno'] },
]

/** Cria os grupos Custos de vendas e Terreno com as categorias que faltam, só para obra. Pode repetir: o que já existe (pelo nome) não se duplica. */
export function incluirCategoriasDeVendas(base: BaseDados, autorId: string, novoId: () => string): Resultado {
  if (!podeGerirCategorias(base, autorId)) return { ok: false, erro: SO_ADMIN_CATEGORIAS }
  let gruposDespesa = base.gruposDespesa
  let categoriasDespesa = base.categoriasDespesa
  let incluidas = 0
  for (const modelo of GRUPOS_DE_VENDA) {
    // Quem já tem o grupo com o nome antigo ("Vendas") continua nele: não nasce um segundo.
    const nomes = modelo.nome === 'Custos de vendas' ? ['Custos de vendas', 'Vendas'] : [modelo.nome]
    let grupo = nomes.map((nome) => gruposDespesa.find((item) => chaveDaAtividade(item.nome) === chaveDaAtividade(nome))).find(Boolean)
    if (!grupo) {
      grupo = { id: novoId(), nome: modelo.nome, uso: 'obra' }
      gruposDespesa = [...gruposDespesa, grupo]
      incluidas += 1
    }
    for (const nome of modelo.categorias) {
      if (categoriasDespesa.some((item) => item.grupoId === grupo!.id && chaveDaAtividade(item.nome) === chaveDaAtividade(nome))) continue
      categoriasDespesa = [...categoriasDespesa, { id: novoId(), grupoId: grupo.id, nome }]
      incluidas += 1
    }
  }
  if (incluidas === 0) return { ok: false, erro: 'Os grupos Custos de vendas e Terreno, com as categorias, já estão cadastrados.' }
  return { ok: true, base: { ...base, gruposDespesa, categoriasDespesa } }
}
