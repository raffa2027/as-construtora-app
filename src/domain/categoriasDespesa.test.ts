import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import {
  categoriasDoGrupo, categoriasParaLancar, definirCategoriaAtiva, definirGrupoAtivo, excluirCategoria, excluirGrupo, incluirCategoriasDeVendas, salvarCategoria, salvarGrupo,
} from '@/domain/categoriasDespesa'
import { itensDoMenu, itensDoMenuDaObra } from '@/domain/menu'
import type { BaseDados } from '@/domain/tipos'

let n = 0
const novoId = () => `id-${++n}`

function cenario() {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const eng = { ...admin, id: 'eng', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
  const base: BaseDados = {
    ...inicial, usuarios: [...inicial.usuarios, eng],
    gruposDespesa: [{ id: 'g1', nome: 'Terreno', uso: 'obra' }, { id: 'g2', nome: 'Mão de obra', uso: 'obra' }, { id: 'g3', nome: 'Administrativo da empresa', uso: 'empresa' }, { id: 'g4', nome: 'Ambos', uso: 'ambos' }],
    categoriasDespesa: [{ id: 'c1', grupoId: 'g1', nome: 'ITBI' }, { id: 'c2', grupoId: 'g2', nome: 'Empreitadas', automatica: true }, { id: 'c3', grupoId: 'g3', nome: 'Contabilidade' }, { id: 'c4', grupoId: 'g4', nome: 'Seguro' }],
  }
  return { base, admin: admin.id, adminUsuario: admin, eng: 'eng', engUsuario: eng, perfil }
}

describe('categorias de despesa', () => {
  it('só o administrador cadastra e altera grupos e categorias', () => {
    const { base, eng, admin } = cenario()
    expect(salvarGrupo(base, eng, { nome: 'Novo', uso: 'obra' }, novoId).ok).toBe(false)
    expect(salvarCategoria(base, eng, { grupoId: 'g1', nome: 'Nova' }, novoId).ok).toBe(false)
    expect(definirCategoriaAtiva(base, eng, 'c1', false).ok).toBe(false)
    expect(definirGrupoAtivo(base, eng, 'g1', false).ok).toBe(false)
    expect(excluirCategoria(base, eng, 'c1').ok).toBe(false)
    expect(excluirGrupo(base, eng, 'g1').ok).toBe(false)
    const novo = salvarGrupo(base, admin, { nome: '  Custos   de vendas ', uso: 'obra' }, novoId)
    if (!novo.ok) throw new Error(novo.erro)
    expect(novo.base.gruposDespesa.at(-1)).toMatchObject({ nome: 'Custos de vendas', uso: 'obra' })
    const cat = salvarCategoria(novo.base, admin, { grupoId: novo.id!, nome: 'Comissões' }, novoId)
    expect(cat.ok).toBe(true)
  })

  it('não repete nome: grupo no cadastro todo, categoria dentro do mesmo grupo, sem diferenciar acento nem maiúscula', () => {
    const { base, admin } = cenario()
    expect(salvarGrupo(base, admin, { nome: 'terreno', uso: 'obra' }, novoId).ok).toBe(false)
    expect(salvarCategoria(base, admin, { grupoId: 'g1', nome: 'itbi' }, novoId).ok).toBe(false)
    expect(salvarCategoria(base, admin, { grupoId: 'g4', nome: 'ITBI' }, novoId).ok).toBe(true)
    expect(salvarCategoria(base, admin, { grupoId: 'g1', nome: ' ' }, novoId).ok).toBe(false)
    expect(salvarCategoria(base, admin, { grupoId: 'inexistente', nome: 'X' }, novoId).ok).toBe(false)
  })

  it('renomear e mudar a categoria de grupo; categoria automática não se altera, inativa nem exclui', () => {
    const { base, admin } = cenario()
    const movida = salvarCategoria(base, admin, { id: 'c1', grupoId: 'g4', nome: 'ITBI e taxas' }, novoId)
    if (!movida.ok) throw new Error(movida.erro)
    expect(categoriasDoGrupo(movida.base, 'g4').map((c) => c.nome)).toEqual(['ITBI e taxas', 'Seguro'])
    expect(salvarCategoria(base, admin, { id: 'c2', grupoId: 'g2', nome: 'Outro' }, novoId).ok).toBe(false)
    expect(definirCategoriaAtiva(base, admin, 'c2', false).ok).toBe(false)
    expect(excluirCategoria(base, admin, 'c2').ok).toBe(false)
    expect(salvarGrupo(base, admin, { id: 'g2', nome: 'Mão de obra', uso: 'empresa' }, novoId).ok).toBe(false)
    expect(definirGrupoAtivo(base, admin, 'g2', false).ok).toBe(false)
  })

  it('inativar tira da escolha do lançamento; grupo só inativa sem categoria ativa e só exclui vazio', () => {
    const { base, admin } = cenario()
    expect(categoriasParaLancar(base, 'obra').map((x) => x.categoria.nome)).toEqual(['Seguro', 'ITBI'])
    expect(categoriasParaLancar(base, 'empresa').map((x) => x.categoria.nome)).toEqual(['Contabilidade', 'Seguro'])
    expect(definirGrupoAtivo(base, admin, 'g1', false).ok).toBe(false)
    expect(excluirGrupo(base, admin, 'g1').ok).toBe(false)
    const a = definirCategoriaAtiva(base, admin, 'c1', false)
    if (!a.ok) throw new Error(a.erro)
    expect(categoriasParaLancar(a.base, 'obra').map((x) => x.categoria.nome)).toEqual(['Seguro'])
    const b = definirGrupoAtivo(a.base, admin, 'g1', false)
    if (!b.ok) throw new Error(b.erro)
    expect(salvarCategoria(b.base, admin, { grupoId: 'g1', nome: 'Outra' }, novoId).ok).toBe(false)
    expect(definirCategoriaAtiva(b.base, admin, 'c1', true).ok).toBe(false)
    const c = excluirCategoria(b.base, admin, 'c1')
    if (!c.ok) throw new Error(c.erro)
    expect(excluirGrupo(c.base, admin, 'g1').ok).toBe(true)
  })

  it('o item do menu aparece só para o administrador', () => {
    const { base, adminUsuario, engUsuario, perfil } = cenario()
    const perfilAdmin = base.perfis.find((p) => p.id === adminUsuario.perfilId)!
    expect(itensDoMenu(base, adminUsuario, perfilAdmin).some((i) => i.id === 'categorias-despesa')).toBe(true)
    expect(itensDoMenu(base, engUsuario, perfil).some((i) => i.id === 'categorias-despesa')).toBe(false)
    expect(itensDoMenuDaObra(base, adminUsuario, perfilAdmin, 'obra-1').some((i) => i.id === 'categorias-despesa')).toBe(true)
    expect(itensDoMenuDaObra(base, engUsuario, perfil, 'obra-1').some((i) => i.id === 'categorias-despesa')).toBe(false)
  })
})

describe('grupos de vendas e terreno', () => {
  it('cria o que falta sem duplicar o que já existe (o grupo Terreno do cenário é aproveitado)', () => {
    const { base, admin, eng } = cenario()
    expect(incluirCategoriasDeVendas(base, eng, novoId).ok).toBe(false)
    const r = incluirCategoriasDeVendas(base, admin, novoId)
    if (!r.ok) throw new Error(r.erro)
    expect(r.base.gruposDespesa.filter((g) => g.nome === 'Terreno')).toHaveLength(1)
    const vendas = r.base.gruposDespesa.find((g) => g.nome === 'Custos de vendas')!
    expect(categoriasDoGrupo(r.base, vendas.id).map((c) => c.nome)).toEqual(expect.arrayContaining(['Comissão do corretor', 'ITBI da venda', 'Produto da Caixa', 'Seguro da Caixa']))
    const terreno = r.base.gruposDespesa.find((g) => g.nome === 'Terreno')!
    expect(categoriasDoGrupo(r.base, terreno.id).map((c) => c.nome)).toEqual(expect.arrayContaining(['ITBI', 'ITBI do terreno', 'Cartório do terreno', 'Valor do terreno']))
    expect(incluirCategoriasDeVendas(r.base, admin, novoId).ok).toBe(false)
  })
})
