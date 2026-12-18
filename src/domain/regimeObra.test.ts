import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { cnpjsParaEncerrar, entradaDoRegime, salvarRegimeDaObra, type EntradaRegime } from '@/domain/regimeObra'
import type { BaseDados } from '@/domain/tipos'

const inicial = criarBaseInicial()
const admin = inicial.usuarios.find((item) => item.administradorGeral)!
const obra = { ...inicial.obras[0] ?? ({} as never), id: 'o1', nome: 'Residencial Teste', status: 'EM EXECUÇÃO' as const }
const base: BaseDados = { ...inicial, obras: [obra] }
const vazio = entradaDoRegime(undefined, () => '')
const ret = (extra: Partial<EntradaRegime> = {}): EntradaRegime => ({ ...vazio, regime: 'ret', cnpj: '11.222.333/0001-81', razaoSocial: 'Filial Teste', situacao: 'ativo', abertoEm: '01/03/2026', ...extra })

describe('regime e CNPJ da obra', () => {
  it('só o administrador altera', () => {
    const outro = { ...admin, id: 'u2', administradorGeral: false }
    const r = salvarRegimeDaObra({ ...base, usuarios: [...base.usuarios, outro] }, 'u2', 'o1', ret())
    expect(r.ok).toBe(false)
  })
  it('exige escolher o regime e valida o CNPJ nos regimes com CNPJ próprio', () => {
    expect(salvarRegimeDaObra(base, admin.id, 'o1', vazio).ok).toBe(false)
    const ruim = salvarRegimeDaObra(base, admin.id, 'o1', ret({ cnpj: '11.111.111/1111-11' }))
    expect(ruim.ok).toBe(false)
    const semData = salvarRegimeDaObra(base, admin.id, 'o1', ret({ situacao: 'encerrado' }))
    expect(semData.ok).toBe(false)
  })
  it('convencional não guarda CNPJ; RET guarda filial', () => {
    const conv = salvarRegimeDaObra(base, admin.id, 'o1', { ...vazio, regime: 'convencional' })
    if (!conv.ok) throw new Error(conv.erro)
    expect(conv.base.dadosFiscaisObra[0]!.regime).toBe('convencional')
    expect(conv.base.dadosFiscaisObra[0]!.cnpjDaObra).toBeUndefined()
    const r = salvarRegimeDaObra(base, admin.id, 'o1', ret())
    if (!r.ok) throw new Error(r.erro)
    expect(r.base.dadosFiscaisObra[0]!.cnpjDaObra).toMatchObject({ cnpj: '11.222.333/0001-81', situacao: 'ativo', abertoEm: '2026-03-01' })
  })
  // Desligado até o módulo de vendas existir (o encerramento é depois da última venda). Religar junto com o módulo.
  it.skip('avisa o administrador quando a obra termina com o CNPJ aberto, e para quando encerra', () => {
    const r = salvarRegimeDaObra(base, admin.id, 'o1', ret())
    if (!r.ok) throw new Error(r.erro)
    const emExecucao = r.base
    expect(cnpjsParaEncerrar(emExecucao, admin.id)).toHaveLength(0)
    const concluida: BaseDados = { ...emExecucao, obras: emExecucao.obras.map((item) => ({ ...item, status: 'OBRA CONCLUÍDA' as const })) }
    expect(cnpjsParaEncerrar(concluida, admin.id)).toHaveLength(1)
    expect(alertasDoUsuario(concluida, admin, inicial.perfis.find((item) => item.id === admin.perfilId)!, '2026-12-17').some((alerta) => alerta.id === 'cnpj-obra-o1')).toBe(true)
    const fechada = salvarRegimeDaObra(concluida, admin.id, 'o1', ret({ situacao: 'encerrado', encerradoEm: '30/11/2026' }))
    if (!fechada.ok) throw new Error(fechada.erro)
    expect(cnpjsParaEncerrar(fechada.base, admin.id)).toHaveLength(0)
  })
})
