import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alteracoesNaoVistas, marcarAlteracaoVista } from '@/domain/alteracoesParceiro'
import { alertasDoUsuario } from '@/domain/alertas'
import { salvarPessoa } from '@/domain/operacoes'
import { rascunhoVazio, type RascunhoPessoa } from '@/domain/pessoa'
import type { BaseDados, Relogio } from '@/domain/tipos'

let n = 0
const relogio: Relogio = { novoId: () => `id-${++n}`, agora: () => '2026-12-12T15:30:00.000Z' }

function cenario() {
  const inicial = criarBaseInicial()
  const modelo = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const eng = { ...modelo, id: 'eng', nome: 'Yuri', administradorGeral: false, perfilId: perfil.id, obraIds: [] as string[] }
  const base: BaseDados = { ...inicial, usuarios: [...inicial.usuarios, eng], atividadesEmpreitada: [{ id: 'a1', nome: 'Alvenaria' }, { id: 'a2', nome: 'Reboco' }] }
  return { base, eng: 'eng', admin: modelo.id, adminUsuario: modelo, engUsuario: eng, perfilEng: perfil }
}

const rascunho = (extra: Partial<RascunhoPessoa> = {}): RascunhoPessoa => ({
  ...rascunhoVazio(), tipoPessoa: 'PF', nome: 'João Pedreiro', cpf: '529.982.247-25', contato: '(62) 99999-0000', pix: 'joao@pix', ...extra,
})

describe('parceiros: edição e alerta para o administrador', () => {
  it('só o administrador cadastra e edita Engenheiro e Encarregado', () => {
    const { base, eng, admin } = cenario()
    expect(salvarPessoa(base, eng, null, rascunho({ papeis: ['ENGENHEIRO'] }), true, relogio).ok).toBe(false)
    expect(salvarPessoa(base, eng, null, rascunho({ papeis: ['EMPREITEIRO', 'ENCARREGADO'] }), true, relogio).ok).toBe(false)
    const feito = salvarPessoa(base, admin, null, rascunho({ papeis: ['ENCARREGADO'] }), true, relogio)
    if (!feito.ok) throw new Error(feito.erro)
    expect(salvarPessoa(feito.base, eng, feito.id!, rascunho({ papeis: ['ENCARREGADO'], contato: '(62) 98888-0000' }), true, relogio).ok).toBe(false)
    expect(salvarPessoa(feito.base, eng, feito.id!, rascunho({ papeis: ['EMPREITEIRO'] }), true, relogio).ok).toBe(false)
  })

  it('sem ver dados bancários, o Pix entra no cadastro novo e não muda depois', () => {
    const { base, eng } = cenario()
    const novo = salvarPessoa(base, eng, null, rascunho({ papeis: ['EMPREITEIRO'] }), false, relogio)
    if (!novo.ok) throw new Error(novo.erro)
    expect(novo.base.pessoas[0]!.pix).toBe('joao@pix')
    const editado = salvarPessoa(novo.base, eng, novo.id!, rascunho({ papeis: ['EMPREITEIRO'], pix: 'outro@pix' }), false, relogio)
    if (!editado.ok) throw new Error(editado.erro)
    expect(editado.base.pessoas[0]!.pix).toBe('joao@pix')
  })

  it('o engenheiro edita os tipos dele, o parceiro mostra que foi modificado e o administrador recebe o alerta', () => {
    const { base, eng, admin, adminUsuario, perfilEng, engUsuario } = cenario()
    const novo = salvarPessoa(base, eng, null, rascunho({ papeis: ['EMPREITEIRO'] }), true, relogio)
    if (!novo.ok) throw new Error(novo.erro)
    // Parceiro novo cadastrado pelo engenheiro: sem alerta e sem marca de modificação.
    expect(novo.base.alteracoesParceiro).toHaveLength(0)
    expect(novo.base.pessoas[0]!.modificadoEm).toBeUndefined()
    const editado = salvarPessoa(novo.base, eng, novo.id!, rascunho({ papeis: ['EMPREITEIRO'], contato: '(62) 98888-0000', pix: 'outro@pix', atividadeIds: ['a1', 'a2'] }), true, relogio)
    if (!editado.ok) throw new Error(editado.erro)
    expect(editado.base.pessoas[0]).toMatchObject({ modificadoEm: '2026-12-12T15:30:00.000Z', modificadoPorNome: 'Yuri' })
    const [registro] = editado.base.alteracoesParceiro
    expect(registro).toMatchObject({ pessoaId: novo.id, porNome: 'Yuri', vistoEm: null })
    const texto = registro!.mudancas.join(' | ')
    expect(texto).toContain('telefone (de "(62) 99999-0000" para "(62) 98888-0000")')
    expect(texto).toContain('atividades (incluiu Alvenaria, Reboco)')
    expect(texto).toContain('dados de pagamento alterados')
    expect(texto).not.toContain('outro@pix')
    // O alerta vai só para o administrador.
    expect(alteracoesNaoVistas(editado.base, admin)).toHaveLength(1)
    expect(alteracoesNaoVistas(editado.base, eng)).toHaveLength(0)
    const alertas = alertasDoUsuario(editado.base, adminUsuario, editado.base.perfis.find((p) => p.id === adminUsuario.perfilId)!, '2026-12-12')
    expect(alertas.find((item) => item.id === `parceiro-modificado-${registro!.id}`)).toMatchObject({ titulo: 'Parceiro modificado: João Pedreiro', rota: `/cadastros/pessoas/${novo.id}` })
    expect(alertasDoUsuario(editado.base, engUsuario, perfilEng, '2026-12-12').some((item) => item.id.startsWith('parceiro-modificado'))).toBe(false)
    // Marcar como visto: só o administrador, e o alerta some.
    expect(marcarAlteracaoVista(editado.base, eng, registro!.id, relogio).ok).toBe(false)
    const visto = marcarAlteracaoVista(editado.base, admin, registro!.id, relogio)
    if (!visto.ok) throw new Error(visto.erro)
    expect(alteracoesNaoVistas(visto.base, admin)).toHaveLength(0)
  })

  it('edição do administrador marca o cadastro, mas não gera alerta; salvar sem mudar nada não gera nada', () => {
    const { base, eng, admin } = cenario()
    const novo = salvarPessoa(base, admin, null, rascunho({ papeis: ['EMPREITEIRO'] }), true, relogio)
    if (!novo.ok) throw new Error(novo.erro)
    const igual = salvarPessoa(novo.base, eng, novo.id!, rascunho({ papeis: ['EMPREITEIRO'] }), true, relogio)
    if (!igual.ok) throw new Error(igual.erro)
    expect(igual.base.alteracoesParceiro).toHaveLength(0)
    expect(igual.base.pessoas[0]!.modificadoEm).toBeUndefined()
    const dele = salvarPessoa(novo.base, admin, novo.id!, rascunho({ papeis: ['EMPREITEIRO'], contato: '(62) 98888-0000' }), true, relogio)
    if (!dele.ok) throw new Error(dele.erro)
    expect(dele.base.alteracoesParceiro).toHaveLength(0)
    expect(dele.base.pessoas[0]!.modificadoPorNome).toBeTruthy()
  })
})
