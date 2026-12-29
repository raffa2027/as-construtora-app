import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { itensDoMenu, itensDoMenuDaObra } from '@/domain/menu'

const base = criarBaseInicial()
const admin = base.usuarios.find((usuario) => usuario.administradorGeral)!
const perfil = (codigo: string) => base.perfis.find((item) => item.codigo === codigo)!

describe('menu lateral', () => {
  it('o administrador vê todos os itens na ordem pedida', () => {
    expect(itensDoMenu(base, admin, perfil('admin'), true).map((item) => item.titulo)).toEqual([
      'Início', 'Alertas', 'Conversas', 'Orçamentos a aprovar', 'Pedidos a aprovar', 'Contas a pagar', 'Contas a receber', 'Fluxo de caixa', 'Resultado das obras', 'Despesas administrativas', 'Categorias de despesa', 'Condições de pagamento', 'Empresas e contas', 'Configurações de vendas',
      'Cadastro de obras', 'Cadastro de parceiros', 'Equipes e profissionais', 'Lista de materiais', 'Tipos de material', 'Atividades de empreitada', 'Modelo de etapas', 'Tabela SINAPI',
      'Documentos da empresa', 'Usuários', 'Perfis', 'Configurações de tela',
    ])
  })

  it('o administrador de outra empresa não vê a Tabela SINAPI', () => {
    expect(itensDoMenu(base, admin, perfil('admin')).map((item) => item.id)).not.toContain('sinapi')
  })

  it('o Diário de pós-obra só aparece no menu de obra concluída', () => {
    const obra = { ...base.obras[0], id: 'obra-p', status: 'EM EXECUÇÃO' as const }
    const emObra = { ...base, obras: [obra] }
    const concluida = { ...base, obras: [{ ...obra, status: 'OBRA CONCLUÍDA' as const }] }
    expect(itensDoMenuDaObra(emObra, admin, perfil('admin'), 'obra-p').map((item) => item.id)).not.toContain('pos-obra')
    expect(itensDoMenuDaObra(concluida, admin, perfil('admin'), 'obra-p').map((item) => item.id)).toContain('pos-obra')
  })

  it('o engenheiro não vê usuários, perfis nem documentos da empresa', () => {
    const engenheiro = { ...admin, id: 'u-eng', perfilId: perfil('engenheiro').id, administradorGeral: false, obraIds: [] }
    const ids = itensDoMenu(base, engenheiro, perfil('engenheiro')).map((item) => item.id)
    expect(ids).toContain('obras')
    // Os documentos das obras são vistos dentro de cada obra, não no menu principal.
    expect(ids).not.toContain('documentos-obras')
    expect(ids).not.toContain('usuarios')
    expect(ids).not.toContain('perfis')
    expect(ids).not.toContain('documentos-empresa')
  })

  it('a tela da obra tem o menu na ordem pedida', () => {
    expect(itensDoMenuDaObra(base, admin, perfil('admin'), 'obra-1').map((item) => item.titulo)).toEqual([
      'Início', 'Alertas', 'Conversas da obra', 'Dados da obra', 'Documentos da obra', 'Cronograma e etapas', 'Diário de obra', 'Orçamentos', 'Orçado × realizado', 'Vendas da obra', 'Documentos de vendas', 'Pedidos de compra', 'Notas e pedidos recebidos', 'Estoque da obra', 'Materiais por tipo',
      'Empreitadas', 'Equipe técnica', 'Despesas da obra', 'Pagamentos e comprovantes', 'Custo da obra', 'Lista de materiais', 'Tipos de material', 'Atividades de empreitada', 'Categorias de despesa', 'Condições de pagamento',
    ])
  })

  it('os itens vêm agrupados, e o engenheiro não recebe o grupo que ficaria vazio', () => {
    const grupos = (lista: { grupo?: string }[]) => [...new Set(lista.map((item) => item.grupo ?? ''))]
    expect(grupos(itensDoMenu(base, admin, perfil('admin')))).toEqual(['', 'Aprovações', 'Financeiro', 'Cadastros', 'Documentos', 'Administração'])
    expect(grupos(itensDoMenuDaObra(base, admin, perfil('admin'), 'obra-1'))).toEqual(['', 'Obra', 'Orçamento', 'Vendas', 'Compras e estoque', 'Mão de obra', 'Financeiro', 'Cadastros'])
    const engenheiro = { ...admin, id: 'u-eng', perfilId: perfil('engenheiro').id, administradorGeral: false, obraIds: [] }
    expect(grupos(itensDoMenu(base, engenheiro, perfil('engenheiro')))).not.toContain('Administração')
    expect(grupos(itensDoMenu(base, engenheiro, perfil('engenheiro')))).not.toContain('Financeiro')
  })

  it('o encarregado vê só o que usa: conversas, consulta de pedidos e notas, estoque, cronograma e diário', () => {
    const encarregado = { ...admin, id: 'u-enc', perfilId: perfil('encarregado').id, administradorGeral: false, obraIds: ['obra-1'] }
    expect(itensDoMenu(base, encarregado, perfil('encarregado')).map((item) => item.titulo)).toEqual(['Início', 'Alertas', 'Conversas'])
    expect(itensDoMenuDaObra(base, encarregado, perfil('encarregado'), 'obra-1').map((item) => item.titulo)).toEqual([
      'Início', 'Alertas', 'Conversas da obra', 'Cronograma e etapas', 'Diário de obra', 'Pedidos de compra', 'Notas e pedidos recebidos', 'Estoque da obra',
    ])
  })

  it('sem obras nem documentos não há alertas', () => {
    expect(alertasDoUsuario(base, admin, perfil('admin'), '2026-12-05')).toEqual([])
  })
})
