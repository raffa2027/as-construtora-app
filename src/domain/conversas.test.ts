import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { apagarMensagem, arquivarObraNasConversas, avisosDeMensagens, obraArquivada, incluirMensagem, conversaDaChave, conversaIdDireta, enviarMensagem, marcarComoLida, mensagemParaOLeitor, mensagensDaConversa, naoLidasPorObra, participantesDaObra, resumosDasConversas, totalDeNaoLidas } from '@/domain/conversas'
import { estruturaVazia } from '@/domain/estrutura'
import type { ArquivoRevisao, BaseDados, Relogio } from '@/domain/tipos'

let n = 0
let hora = 0
const relogio: Relogio = { agora: () => `2026-12-10T12:${String(++hora).padStart(2, '0')}:00.000Z`, novoId: () => `id-${++n}` } as Relogio
const foto: ArquivoRevisao = { nomeArquivo: 'foto.jpg', mime: 'image/jpeg', tamanho: 10, uri: 'file:///foto.jpg' } as ArquivoRevisao

function cenario() {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((u) => u.administradorGeral)!
  const obra = (id: string) => ({
    id, nome: `Obra ${id}`, endereco: '', cidade: '', uf: '', status: 'EM EXECUÇÃO' as const, inicio: null, previsaoTermino: null, dataRealTermino: null,
    dataFinalizacaoEmpreendimento: null, dataInicioVendas: null, areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '',
    dataPesosDefinidos: null, campos: [], estrutura: estruturaVazia(),
  })
  const usuario = (id: string, codigo: 'engenheiro' | 'encarregado', obraIds: string[]) => ({ ...admin, id, nome: id, administradorGeral: false, perfilId: inicial.perfis.find((x) => x.codigo === codigo)!.id, obraIds })
  const base: BaseDados = {
    ...inicial,
    obras: [obra('o1'), obra('o2')],
    usuarios: [...inicial.usuarios, usuario('yuri', 'engenheiro', ['o1']), usuario('enc', 'encarregado', ['o1']), usuario('outro', 'engenheiro', ['o2'])],
  }
  return { base, admin: admin.id }
}

describe('conversas da obra', () => {
  it('junta a mensagem já montada sobre uma base mais nova, sem duplicar nem perder a outra', () => {
    const { base, admin } = cenario()
    const a = enviarMensagem(base, 'yuri', 'o1', 'grupo', { texto: 'primeira' }, relogio)
    const b = enviarMensagem(base, 'yuri', 'o1', 'grupo', { texto: 'segunda' }, relogio)
    if (!a.ok || !b.ok) throw new Error('falhou')
    const juntas = incluirMensagem(a.base, b.base.mensagens.at(-1)!)
    expect(juntas.mensagens.map((item) => item.texto)).toEqual(['primeira', 'segunda'])
    expect(incluirMensagem(juntas, b.base.mensagens.at(-1)!)).toBe(juntas)
    expect(totalDeNaoLidas(juntas, admin)).toBe(2)
  })

  it('arquiva a obra só para a pessoa, e mensagem nova de outra a traz de volta', () => {
    const { base, admin } = cenario()
    const arquivada = arquivarObraNasConversas(base, 'yuri', 'o1', '2026-12-10T12:00:00.000Z')
    expect(obraArquivada(arquivada, 'yuri', 'o1')).toBe(true)
    expect(obraArquivada(arquivada, admin, 'o1')).toBe(false)
    const minha = enviarMensagem(arquivada, 'yuri', 'o1', 'grupo', { texto: 'eu' }, relogio)
    expect(minha.ok && obraArquivada(minha.base, 'yuri', 'o1')).toBe(true)
    const deOutro = enviarMensagem(arquivada, admin, 'o1', 'grupo', { texto: 'voltou' }, relogio)
    expect(deOutro.ok && obraArquivada(deOutro.base, 'yuri', 'o1')).toBe(false)
    expect(obraArquivada(arquivarObraNasConversas(arquivada, 'yuri', 'o1', ''), 'yuri', 'o1')).toBe(false)
  })

  it('monta uma notificação por mensagem não lida, só para quem recebe', () => {
    const { base, admin } = cenario()
    const a = enviarMensagem(base, admin, 'o1', 'grupo', { texto: 'Bom dia' }, relogio)
    const b = enviarMensagem(a.ok ? a.base : base, admin, 'o1', 'yuri', { texto: '', anexos: [foto] }, relogio)
    if (!b.ok) throw new Error('falhou')
    const avisos = avisosDeMensagens(b.base, 'yuri')
    expect(avisos.map((item) => [item.corpo, item.rota])).toEqual([['Bom dia', '/andamento/o1/conversas/grupo'], ['Mandou uma foto', `/andamento/o1/conversas/${admin}`]])
    expect(avisosDeMensagens(b.base, admin)).toEqual([])
    expect(avisosDeMensagens(marcarComoLida(b.base, 'yuri', 'o1', 'grupo'), 'yuri')).toHaveLength(1)
  })

  it('participam o administrador e quem atua na obra, não quem é de outra', () => {
    const { base, admin } = cenario()
    expect(participantesDaObra(base, 'o1').map((u) => u.id).sort()).toEqual([base.usuarios.find((u) => u.administradorGeral)!.id, 'enc', 'yuri'].sort())
    expect(conversaDaChave(base, 'outro', 'o1', 'grupo')).toBeNull()
    // Engenheiro e encarregado não conversam entre si: só com o administrador ou no grupo.
    expect(conversaDaChave(base, 'yuri', 'o1', 'enc')).toBeNull()
    expect(conversaDaChave(base, 'yuri', 'o1', admin)?.id).toBe(conversaIdDireta('o1', admin, 'yuri'))
    expect(conversaDaChave(base, admin, 'o1', 'enc')?.id).toBe(conversaIdDireta('o1', admin, 'enc'))
    expect(conversaDaChave(base, 'yuri', 'o1', 'outro')).toBeNull()
  })

  it('envia texto e foto; precisa de um dos dois; quem é de fora não envia', () => {
    const { base } = cenario()
    expect(enviarMensagem(base, 'yuri', 'o1', 'grupo', { texto: '  ' }, relogio).ok).toBe(false)
    expect(enviarMensagem(base, 'outro', 'o1', 'grupo', { texto: 'oi' }, relogio).ok).toBe(false)
    const ok = enviarMensagem(base, 'yuri', 'o1', 'grupo', { texto: ' Cimento chegou ', anexos: [foto] }, relogio)
    expect(ok.ok && ok.base.mensagens[0]).toMatchObject({ texto: 'Cimento chegou', tipo: 'grupo', remetenteNome: 'yuri' })
    expect(ok.ok && ok.base.mensagens[0]!.anexos).toHaveLength(1)
  })

  it('conta mensagens novas por obra, some ao ler, e só a conversa direta dos dois aparece para eles', () => {
    const { base, admin } = cenario()
    const a = enviarMensagem(base, admin, 'o1', 'grupo', { texto: 'Bom dia' }, relogio)
    const b = enviarMensagem(a.ok ? a.base : base, admin, 'o1', 'yuri', { texto: 'Só para você' }, relogio)
    if (!a.ok || !b.ok) throw new Error('falhou')
    expect(totalDeNaoLidas(b.base, 'yuri')).toBe(2)
    expect(totalDeNaoLidas(b.base, 'enc')).toBe(1)
    expect(totalDeNaoLidas(b.base, 'outro')).toBe(0)
    expect(totalDeNaoLidas(b.base, admin)).toBe(0)
    const lida = marcarComoLida(b.base, 'yuri', 'o1', 'grupo')
    expect(totalDeNaoLidas(lida, 'yuri')).toBe(1)
    expect(marcarComoLida(lida, 'yuri', 'o1', 'grupo')).toBe(lida)
    const resumo = resumosDasConversas(b.base, 'yuri', 'o1')
    expect(resumo[0]).toMatchObject({ tipo: 'direta', chave: admin, naoLidas: 1 })
    expect(resumo.find((item) => item.tipo === 'grupo')).toMatchObject({ naoLidas: 1 })
    expect(naoLidasPorObra(b.base, 'yuri')).toMatchObject([{ obraId: 'o1', total: 2, remetentes: [base.usuarios.find((u) => u.id === admin)!.nome] }])
  })

  it('apagar esconde o conteúdo de todos, menos do administrador, que mantém o original', () => {
    const { base, admin } = cenario()
    const a = enviarMensagem(base, 'yuri', 'o1', 'grupo', { texto: 'Combinei errado', anexos: [foto] }, relogio)
    if (!a.ok) throw new Error(a.erro)
    expect(apagarMensagem(a.base, 'enc', a.id!, relogio).ok).toBe(false)
    const b = apagarMensagem(a.base, 'yuri', a.id!, relogio)
    if (!b.ok) throw new Error(b.erro)
    expect(apagarMensagem(b.base, 'yuri', a.id!, relogio).ok).toBe(false)
    const guardada = b.base.mensagens[0]!
    expect(guardada).toMatchObject({ texto: '', anexos: [] })
    expect(mensagemParaOLeitor(b.base, 'enc', guardada)).toMatchObject({ texto: '', apagadaPor: 'yuri', conteudoMantido: false })
    expect(mensagemParaOLeitor(b.base, admin, guardada)).toMatchObject({ texto: 'Combinei errado', apagadaPor: 'yuri', conteudoMantido: true })
    expect(mensagemParaOLeitor(b.base, admin, guardada).anexos).toHaveLength(1)
    // O administrador também apaga a de outro; apagada não conta como nova.
    const c = enviarMensagem(base, 'yuri', 'o1', 'grupo', { texto: 'x' }, relogio)
    if (!c.ok) throw new Error(c.erro)
    expect(apagarMensagem(c.base, admin, c.id!, relogio).ok).toBe(true)
  })

  it('o administrador é avisado na lista de Alertas, com o nome da obra', () => {
    const { base, admin } = cenario()
    const a = enviarMensagem(base, 'yuri', 'o1', 'grupo', { texto: 'Chegou o material' }, relogio)
    if (!a.ok) throw new Error(a.erro)
    const usuario = a.base.usuarios.find((u) => u.id === admin)!
    const alerta = alertasDoUsuario(a.base, usuario, a.base.perfis.find((p) => p.id === usuario.perfilId)!, '2026-12-10').find((x) => x.id === 'conversa-o1')
    expect(alerta).toMatchObject({ titulo: '1 mensagem nova', rota: '/andamento/o1/conversas' })
    expect(alerta?.detalhe).toContain('Obra o1')
    expect(mensagensDaConversa(a.base, 'o1:grupo')).toHaveLength(1)
  })

  it('na direta, o que o administrador recebeu some só para ele; no grupo, some para todos', () => {
    const { base, admin } = cenario()
    const direta = enviarMensagem(base, 'yuri', 'o1', admin, { texto: 'para você' }, relogio)
    if (!direta.ok) throw new Error(direta.erro)
    const apagou = apagarMensagem(direta.base, admin, direta.id!, relogio)
    if (!apagou.ok) throw new Error(apagou.erro)
    const mensagem = apagou.base.mensagens.find((item) => item.id === direta.id)!
    expect([mensagemParaOLeitor(apagou.base, admin, mensagem).ocultaParaMim, mensagemParaOLeitor(apagou.base, 'yuri', mensagem)]).toMatchObject([true, { texto: 'para você', ocultaParaMim: false }])
    expect(apagarMensagem(apagou.base, admin, direta.id!, relogio).ok).toBe(false)

    const grupo = enviarMensagem(base, 'yuri', 'o1', 'grupo', { texto: 'no grupo' }, relogio)
    if (!grupo.ok) throw new Error(grupo.erro)
    const noGrupo = apagarMensagem(grupo.base, admin, grupo.id!, relogio)
    if (!noGrupo.ok) throw new Error(noGrupo.erro)
    expect(mensagemParaOLeitor(noGrupo.base, 'enc', noGrupo.base.mensagens.find((item) => item.id === grupo.id)!)).toMatchObject({ texto: '', apagadaPor: expect.any(String) })
  })
})
