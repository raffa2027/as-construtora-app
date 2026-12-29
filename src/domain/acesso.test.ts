import { estruturaVazia } from '@/domain/estrutura'
import { describe, expect, it } from 'vitest'
import { bloquearUsuario, concluirRecuperacaoEmail, doisFatoresExigido, redefinirSenha, solicitarRecuperacaoEmail, tentarLogin, trocarSenha } from '@/domain/acesso'
import { podeEncerrarObra } from '@/domain/permissoes'
import { sha256 } from '@/domain/senha'
import { criarBaseInicial } from '@/dados/seed'
import type { BaseDados } from '@/domain/tipos'

const relogio = { novoId: (() => { let n = 0; return () => `e-${++n}` })(), agora: '2026-11-29T12:00:00.000Z' }

function base(): BaseDados {
  const inicial = criarBaseInicial()
  return {
    ...inicial,
    usuarios: inicial.usuarios.map((usuario) => ({ ...usuario, trocaSenhaObrigatoria: false, senhaHash: sha256('telha-ok-10') })),
  }
}

describe('acesso', () => {
  it('trava por 15 minutos após 5 senhas erradas e registra o login', () => {
    let dados = base()
    for (let i = 0; i < 4; i += 1) {
      const falha = tentarLogin(dados, 'email@email.com', sha256('errada-12'), { ...relogio, agora: '2026-11-29T12:00:00.000Z' })
      expect(falha.ok).toBe(false)
      dados = falha.base
    }
    const quinta = tentarLogin(dados, 'email@email.com', sha256('errada-12'), relogio)
    expect(quinta.ok).toBe(false)
    if (quinta.ok) return
    expect(quinta.erro).toMatch(/15 minutos/)
    expect(quinta.base.usuarios[0]?.bloqueioAte).toBe('2026-11-29T12:15:00.000Z')
    const durante = tentarLogin(quinta.base, 'email@email.com', sha256('telha-ok-10'), { ...relogio, agora: '2026-11-29T12:10:00.000Z' })
    expect(durante.ok).toBe(false)
    const depois = tentarLogin(quinta.base, 'email@email.com', sha256('telha-ok-10'), { ...relogio, agora: '2026-11-29T12:16:00.000Z' })
    expect(depois.ok).toBe(true)
    if (depois.ok) expect(depois.base.eventosAcesso.some((item) => item.tipo === 'login')).toBe(true)
  })

  it('a troca no primeiro acesso e a redefinição não guardam a senha em claro', () => {
    const dados = base()
    const trocada = trocarSenha(dados, 'usuario-rafael', sha256('telha-ok-10'), 'nova-telha-2', relogio)
    expect(trocada.ok).toBe(true)
    if (!trocada.ok) return
    expect(trocada.base.usuarios[0]?.senhaHash).toBe(sha256('nova-telha-2'))
    expect(trocada.base.usuarios[0]?.trocaSenhaObrigatoria).toBe(false)
    expect(JSON.stringify(trocada.base.eventosAcesso)).not.toContain('nova-telha-2')
    const curta = trocarSenha(dados, 'usuario-rafael', sha256('telha-ok-10'), 'curta', relogio)
    expect(curta.ok).toBe(false)

    const redefinida = redefinirSenha(trocada.base, 'usuario-rafael', 'usuario-rafael', relogio)
    expect(redefinida.ok).toBe(true)
    if (!redefinida.ok) return
    expect(redefinida.senhaProvisoria.length).toBeGreaterThanOrEqual(8)
    expect(redefinida.base.usuarios[0]?.trocaSenhaObrigatoria).toBe(true)
    expect(redefinida.base.usuarios[0]?.senhaHash).toBe(sha256(redefinida.senhaProvisoria))
    expect(JSON.stringify(redefinida.base.eventosAcesso)).not.toContain(redefinida.senhaProvisoria)
  })

  it('recuperação por e-mail nasce desligada e, ligada, expira em 1 hora', () => {
    const dados = base()
    expect(solicitarRecuperacaoEmail(dados, 'email@email.com', relogio).ok).toBe(false)
    const ligada = { ...dados, configuracao: { ...dados.configuracao, recuperacaoEmailLigada: true } }
    const pedida = solicitarRecuperacaoEmail(ligada, 'email@email.com', relogio)
    expect(pedida.ok).toBe(true)
    if (!pedida.ok) return
    expect(pedida.recuperacao.expiraEm).toBe('2026-11-29T13:00:00.000Z')
    const expirada = concluirRecuperacaoEmail(pedida.base, pedida.recuperacao.id, 'outra-telha-3', { ...relogio, agora: '2026-11-29T13:00:01.000Z' })
    expect(expirada.ok).toBe(false)
    const noPrazo = concluirRecuperacaoEmail(pedida.base, pedida.recuperacao.id, 'outra-telha-3', { ...relogio, agora: '2026-11-29T12:30:00.000Z' })
    expect(noPrazo.ok).toBe(true)
  })

  it('o master não é bloqueado e o 2FA fica desligado', () => {
    const dados = base()
    expect(doisFatoresExigido(dados.usuarios[0]!, dados)).toBe(false)
    expect(bloquearUsuario(dados, 'usuario-rafael', 'usuario-rafael', true, relogio).ok).toBe(false)
    const ligado = { ...dados, configuracao: { ...dados.configuracao, doisFatoresMasterAtivo: true } }
    expect(doisFatoresExigido(ligado.usuarios[0]!, ligado)).toBe(true)
    const login = tentarLogin(ligado, 'email@email.com', sha256('telha-ok-10'), relogio)
    expect(login.ok).toBe(false)
  })

  it('obra concluída e empreendimento finalizado só o master ou quem ele delegar, na obra dele', () => {
    const dados = base()
    const perfilAdmin = dados.perfis[0]!
    const master = dados.usuarios[0]!
    const outro = { ...master, id: 'admin-2', administradorGeral: false, obraIds: ['obra-1'], email: 'admin2@andrade-silva.local' }
    const comObra = {
      ...dados,
      usuarios: [...dados.usuarios, outro],
      obras: [{
        id: 'obra-1', nome: 'Obra', endereco: '', cidade: '', uf: '', status: 'EM EXECUÇÃO' as const, inicio: null,
        previsaoTermino: null, dataRealTermino: null, dataFinalizacaoEmpreendimento: null, dataInicioVendas: null,
        areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '', dataPesosDefinidos: null, campos: [], estrutura: estruturaVazia(),
      }, {
        id: 'obra-2', nome: 'Outra', endereco: '', cidade: '', uf: '', status: 'EM EXECUÇÃO' as const, inicio: null,
        previsaoTermino: null, dataRealTermino: null, dataFinalizacaoEmpreendimento: null, dataInicioVendas: null,
        areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '', dataPesosDefinidos: null, campos: [], estrutura: estruturaVazia(),
      }],
    }
    expect(podeEncerrarObra(master, perfilAdmin, comObra, 'obra-2', 'obra_concluida')).toBe(true)
    expect(podeEncerrarObra(outro, perfilAdmin, comObra, 'obra-1', 'obra_concluida')).toBe(false)
    expect(podeEncerrarObra(outro, perfilAdmin, comObra, 'obra-2', 'empreendimento_finalizado')).toBe(false)
    const delegado = {
      ...comObra,
      overridesPermissao: [{ id: 'o1', usuarioId: 'admin-2', modulo: 'obra_concluida' as const, acao: 'aprovar' as const, efeito: 'conceder' as const }],
    }
    expect(podeEncerrarObra(outro, perfilAdmin, delegado, 'obra-1', 'obra_concluida')).toBe(true)
    expect(podeEncerrarObra(outro, perfilAdmin, delegado, 'obra-2', 'obra_concluida')).toBe(false)
  })
})
