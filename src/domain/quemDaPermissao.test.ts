import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { atualizarPerfil, atualizarUsuario } from '@/domain/operacoes'
import { permissoesVazias } from '@/domain/permissoes'
import type { BaseDados, Perfil, Usuario } from '@/domain/tipos'

const relogio = { novoId: () => 'novo', agora: () => '2026-12-29T12:00:00Z' }

function cenario() {
  const inicial = criarBaseInicial()
  const rh: Perfil = { id: 'perfil-rh', nome: 'RH', codigo: null, sistema: false, acessoTotal: false, permissoes: { ...permissoesVazias(), usuarios: { ver: true, lancar: true, aprovar: true, excluir: true } } }
  const molde = inicial.usuarios[0]!
  const pessoa = (id: string, perfilId: string): Usuario => ({ ...molde, id, nome: `Pessoa ${id}`, email: `${id}@teste.test`, perfilId, administradorGeral: false, ativo: true, obraIds: [] })
  const base: BaseDados = { ...inicial, perfis: [...inicial.perfis, rh], usuarios: [...inicial.usuarios, pessoa('rh', 'perfil-rh'), pessoa('outro', 'perfil-encarregado')] }
  const entrada = (usuario: Usuario, partes: object = {}) => ({ nome: usuario.nome, email: usuario.email, senha: '', perfilId: usuario.perfilId, ativo: usuario.ativo, obraIds: usuario.obraIds, overrides: [], parceiroId: null, ...partes })
  const usuario = (id: string) => base.usuarios.find((item) => item.id === id)!
  return { base, rh, admin: molde.id, entrada, usuario }
}

describe('só o administrador distribui permissões', () => {
  it('quem cuida de usuários não se promove nem cria administrador', () => {
    const { base, entrada, usuario } = cenario()
    expect(atualizarUsuario(base, 'rh', 'rh', entrada(usuario('rh'), { perfilId: 'perfil-admin' }), null, relogio).ok).toBe(false)
    expect(atualizarUsuario(base, 'rh', 'outro', entrada(usuario('outro'), { perfilId: 'perfil-admin' }), null, relogio).ok).toBe(false)
    expect(atualizarUsuario(base, 'rh', 'outro', entrada(usuario('outro'), { perfilId: 'perfil-engenheiro' }), null, relogio).ok).toBe(true)
  })

  it('não liga permissão em perfil nem concede extra, mas restringe', () => {
    const { base, rh, admin, entrada, usuario } = cenario()
    const mais = { ...rh.permissoes, orcamento: { ...rh.permissoes.orcamento, aprovar: true } }
    expect(atualizarPerfil(base, 'rh', rh.id, 'RH', mais).ok).toBe(false)
    expect(atualizarPerfil(base, admin, rh.id, 'RH', mais).ok).toBe(true)
    const extra = (efeito: string) => entrada(usuario('outro'), { overrides: [{ modulo: 'orcamento', acao: 'aprovar', efeito }] })
    expect(atualizarUsuario(base, 'rh', 'outro', extra('conceder'), null, relogio).ok).toBe(false)
    expect(atualizarUsuario(base, 'rh', 'outro', extra('revogar'), null, relogio).ok).toBe(true)
    expect(atualizarUsuario(base, admin, 'outro', extra('conceder'), null, relogio).ok).toBe(true)
  })
})
