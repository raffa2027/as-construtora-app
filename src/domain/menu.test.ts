import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { itensDoMenu, itensDoMenuDaObra } from '@/domain/menu'

const base = criarBaseInicial()
const admin = base.usuarios.find((usuario) => usuario.administradorGeral)!
const perfil = (codigo: string) => base.perfis.find((item) => item.codigo === codigo)!

describe('menu lateral', () => {
  it('o administrador vê todos os itens na ordem pedida', () => {
    expect(itensDoMenu(base, admin, perfil('admin')).map((item) => item.titulo)).toEqual([
      'Início', 'Alertas', 'Orçamentos a aprovar', 'Pedidos a aprovar', 'Conversas', 'Configurações', 'Usuários', 'Perfis', 'Cadastro de obras',
      'Documentos da empresa', 'Documentos de obras', 'Cadastro de parceiros', 'Equipes e profissionais',
      'Modelo de etapas', 'Tabela SINAPI', 'Lista de materiais', 'Atividades de empreitada', 'Categorias de despesa', 'Despesas da empresa', 'Contas a pagar', 'Resumo da empresa',
    ])
  })

  it('o engenheiro não vê usuários, perfis nem documentos da empresa', () => {
    const engenheiro = { ...admin, id: 'u-eng', perfilId: perfil('engenheiro').id, administradorGeral: false, obraIds: [] }
    const ids = itensDoMenu(base, engenheiro, perfil('engenheiro')).map((item) => item.id)
    expect(ids).toContain('obras')
    // Documentos de obras é o cadastro de tipos; o engenheiro vê os documentos dentro de cada obra.
    expect(ids).not.toContain('documentos-obras')
    expect(ids).not.toContain('usuarios')
    expect(ids).not.toContain('perfis')
    expect(ids).not.toContain('documentos-empresa')
  })

  it('a tela da obra tem o menu na ordem pedida', () => {
    expect(itensDoMenuDaObra(base, admin, perfil('admin'), 'obra-1').map((item) => item.titulo)).toEqual([
      'Dados da obra', 'Documentos da obra', 'Cronograma e etapas', 'Diário de obra', 'Orçamentos', 'Compras e estoque', 'Notas e pedidos', 'Estoque da obra', 'Orçado × realizado', 'Mão de obra e contratos', 'Equipe técnica', 'Pagamentos e comprovantes', 'Despesas da obra', 'Resumo de despesas', 'Lista de materiais', 'Atividades de empreitada', 'Categorias de despesa',
    ])
  })

  it('sem obras nem documentos não há alertas', () => {
    expect(alertasDoUsuario(base, admin, perfil('admin'), '2026-12-05')).toEqual([])
  })
})
