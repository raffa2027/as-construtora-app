import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { itensDoMenu } from '@/domain/menu'

const base = criarBaseInicial()
const admin = base.usuarios.find((usuario) => usuario.administradorGeral)!
const perfil = (codigo: string) => base.perfis.find((item) => item.codigo === codigo)!

describe('menu lateral', () => {
  it('o administrador vê todos os itens na ordem pedida', () => {
    expect(itensDoMenu(base, admin, perfil('admin')).map((item) => item.titulo)).toEqual([
      'Início', 'Alertas', 'Conversas', 'Configurações', 'Usuários', 'Perfis', 'Cadastro de obras',
      'Documentos da empresa', 'Documentos das obras', 'Cadastro de parceiros',
    ])
  })

  it('o engenheiro não vê usuários, perfis nem documentos da empresa', () => {
    const engenheiro = { ...admin, id: 'u-eng', perfilId: perfil('engenheiro').id, administradorGeral: false, obraIds: [] }
    const ids = itensDoMenu(base, engenheiro, perfil('engenheiro')).map((item) => item.id)
    expect(ids).toContain('documentos-obras')
    expect(ids).not.toContain('usuarios')
    expect(ids).not.toContain('perfis')
    expect(ids).not.toContain('documentos-empresa')
  })

  it('sem obras nem documentos não há alertas', () => {
    expect(alertasDoUsuario(base, admin, perfil('admin'), '2026-12-05')).toEqual([])
  })
})
