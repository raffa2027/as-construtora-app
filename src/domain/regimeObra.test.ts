import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { cnpjsParaEncerrar, desfazerEncerramentoDoCnpj, encerrarCnpjDaObra, entradaDoRegime, salvarRegimeComEmpresa, salvarRegimeDaObra, type EntradaRegime } from '@/domain/regimeObra'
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
  it('avisa o administrador só quando todas as vendas terminam com o CNPJ aberto, e para quando encerra', () => {
    const r = salvarRegimeDaObra(base, admin.id, 'o1', ret())
    if (!r.ok) throw new Error(r.erro)
    const emExecucao = r.base
    expect(cnpjsParaEncerrar(emExecucao, admin.id)).toHaveLength(0)
    const concluidaSemVendas: BaseDados = {
      ...emExecucao,
      obras: emExecucao.obras.map((item) => ({ ...item, status: 'OBRA CONCLUÍDA' as const })),
      unidades: [{ id: 'u1', obraId: 'o1', numero: '101' } as never, { id: 'u2', obraId: 'o1', numero: '102' } as never],
    }
    // Obra concluída, mas as vendas não terminaram: ainda não avisa.
    expect(cnpjsParaEncerrar(concluidaSemVendas, admin.id)).toHaveLength(0)
    const venda = (unidadeId: string, concluida: boolean) => ({ id: `v-${unidadeId}`, obraId: 'o1', unidadeId, etapas: concluida ? [{ chave: 'recebido' }] : [] }) as never
    const umaPendente: BaseDados = { ...concluidaSemVendas, vendasUnidade: [venda('u1', true), venda('u2', false)] }
    expect(cnpjsParaEncerrar(umaPendente, admin.id)).toHaveLength(0)
    const concluida: BaseDados = { ...concluidaSemVendas, vendasUnidade: [venda('u1', true), venda('u2', true)] }
    expect(cnpjsParaEncerrar(concluida, admin.id)).toHaveLength(1)
    expect(alertasDoUsuario(concluida, admin, inicial.perfis.find((item) => item.id === admin.perfilId)!, '2026-12-17').some((alerta) => alerta.id === 'cnpj-obra-o1')).toBe(true)
    const fechada = salvarRegimeDaObra(concluida, admin.id, 'o1', ret({ situacao: 'encerrado', encerradoEm: '30/11/2026' }))
    if (!fechada.ok) throw new Error(fechada.erro)
    expect(cnpjsParaEncerrar(fechada.base, admin.id)).toHaveLength(0)
  })

  it('só encerra o CNPJ depois que todas as vendas estiverem concluídas', () => {
    const r = salvarRegimeDaObra(base, admin.id, 'o1', ret())
    if (!r.ok) throw new Error(r.erro)
    const unidades = [{ id: 'u1', obraId: 'o1', numero: '101' } as never, { id: 'u2', obraId: 'o1', numero: '102' } as never]
    const venda = (unidadeId: string, concluida: boolean) => ({ id: `v-${unidadeId}`, obraId: 'o1', unidadeId, etapas: concluida ? [{ chave: 'recebido' }] : [] }) as never
    const pendente = encerrarCnpjDaObra({ ...r.base, unidades, vendasUnidade: [venda('u1', true), venda('u2', false)] }, admin.id, 'o1', '10/12/2026')
    expect(pendente.ok).toBe(false)
    if (!pendente.ok) expect(pendente.erro).toContain('102')
    expect(encerrarCnpjDaObra({ ...r.base, unidades, vendasUnidade: [venda('u1', true), venda('u2', true)] }, admin.id, 'o1', '10/12/2026').ok).toBe(true)
    // Obra sem unidade cadastrada não tem venda para conferir.
    expect(encerrarCnpjDaObra(r.base, admin.id, 'o1', '10/12/2026').ok).toBe(true)
  })
  it('encerra só o CNPJ, sem mexer no regime, valida a data e permite desfazer', () => {
    const r = salvarRegimeDaObra(base, admin.id, 'o1', ret())
    if (!r.ok) throw new Error(r.erro)
    expect(encerrarCnpjDaObra(r.base, admin.id, 'o1', '').ok).toBe(false)
    expect(encerrarCnpjDaObra(r.base, admin.id, 'o1', '31/02/2026').ok).toBe(false)
    expect(encerrarCnpjDaObra(r.base, admin.id, 'o1', '01/01/2026').ok).toBe(false)
    expect(encerrarCnpjDaObra(r.base, 'ninguem', 'o1', '10/12/2026').ok).toBe(false)
    const fechado = encerrarCnpjDaObra(r.base, admin.id, 'o1', '10/12/2026')
    if (!fechado.ok) throw new Error(fechado.erro)
    const dados = fechado.base.dadosFiscaisObra[0]!
    expect(dados.regime).toBe('ret')
    expect(dados.cnpjDaObra).toMatchObject({ situacao: 'encerrado', encerradoEm: '2026-12-10', cnpj: '11.222.333/0001-81', razaoSocial: 'Filial Teste' })
    expect(encerrarCnpjDaObra(fechado.base, admin.id, 'o1', '11/12/2026').ok).toBe(false)
    const reaberto = desfazerEncerramentoDoCnpj(fechado.base, admin.id, 'o1')
    if (!reaberto.ok) throw new Error(reaberto.erro)
    expect(reaberto.base.dadosFiscaisObra[0]!.cnpjDaObra).toMatchObject({ situacao: 'ativo', encerradoEm: null })
    expect(desfazerEncerramentoDoCnpj(reaberto.base, admin.id, 'o1').ok).toBe(false)
  })
})

describe('regime com a empresa escolhida', () => {
  const filial = { id: 'e1', tipo: 'FILIAL_RET' as const, razaoSocial: 'Filial Teste', cnpj: '11222333000181', contas: [] }

  it('grava o CNPJ da obra e passa a empresa a ser a que vende', () => {
    const r = salvarRegimeComEmpresa({ ...base, empresas: [filial] }, admin.id, 'o1', ret(), 'e1')
    if (!r.ok) throw new Error(r.erro)
    expect(r.base.obras[0]!.empresaDeVendasId).toBe('e1')
    expect(r.base.dadosFiscaisObra[0]!.cnpjDaObra?.cnpj).toBe('11.222.333/0001-81')
  })

  it('sem empresa só grava o regime', () => {
    const r = salvarRegimeComEmpresa(base, admin.id, 'o1', ret({ cnpj: '', razaoSocial: '', situacao: 'em_abertura', abertoEm: '' }), null)
    if (!r.ok) throw new Error(r.erro)
    expect(r.base.obras[0]!.empresaDeVendasId ?? null).toBeNull()
  })
})
