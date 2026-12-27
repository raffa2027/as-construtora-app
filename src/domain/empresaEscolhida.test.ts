import { describe, expect, it } from 'vitest'
import { contaDaEmpresa, escolhaValida, obrasDaEmpresa, opcoesDeEmpresa } from '@/domain/empresaEscolhida'
import type { Empresa, Obra } from '@/domain/tipos'

const empresa = (id: string, tipo: Empresa['tipo'], nomeAbreviado?: string): Empresa => ({ id, tipo, razaoSocial: id, nomeAbreviado, cnpj: '', contas: [] })
const obra = (id: string, empresaDeVendasId?: string) => ({ id, empresaDeVendasId }) as Obra
const empresas = [empresa('matriz', 'CONSTRUTORA', 'A&S Matriz'), empresa('filial', 'FILIAL_RET'), empresa('spe1', 'SPE'), empresa('spe2', 'SPE')]
const obras = [obra('convencional', 'matriz'), obra('ret', 'filial'), obra('sem'), obra('a', 'spe1'), obra('b', 'spe2')]
const ids = (escolha: string) => obrasDaEmpresa({ empresas, obras }, obras, escolha).map((item) => item.id)

describe('empresa em que se trabalha', () => {
  it('a construtora junta as suas obras, as em RET e as sem empresa; cada SPE mostra só as dela', () => {
    expect(ids('matriz')).toEqual(['convencional', 'ret', 'sem'])
    expect(ids('spe1')).toEqual(['a'])
    expect(ids('')).toEqual(['convencional', 'ret', 'sem'])
    expect(ids('apagada')).toEqual(['convencional', 'ret', 'sem'])
  })

  it('a lista traz construtoras e SPEs pelo nome abreviado, sem a filial do RET', () => {
    expect(opcoesDeEmpresa({ empresas, obras }).map((item) => item.nome)).toEqual(['A&S Matriz', 'spe1', 'spe2'])
  })

  it('sem construtora cadastrada, as obras sem empresa continuam alcançáveis; sem empresa nenhuma, aparece tudo', () => {
    const so = { empresas: [empresa('spe1', 'SPE')], obras: [obra('sem'), obra('a', 'spe1')] }
    expect(escolhaValida(so, '')).toBe('construtora')
    expect(obrasDaEmpresa(so, so.obras, '').map((item) => item.id)).toEqual(['sem'])
    expect(obrasDaEmpresa({ empresas: [], obras }, obras, '')).toHaveLength(5)
  })

  it('no financeiro, cada empresa vê as contas das suas obras; a despesa sem obra aparece em todas', () => {
    const daSpe = contaDaEmpresa({ empresas, obras }, 'spe1')
    expect([daSpe('a'), daSpe('ret'), daSpe('b'), daSpe(null), daSpe('')]).toEqual([true, false, false, true, true])
    expect(contaDaEmpresa({ empresas, obras }, 'matriz')('ret')).toBe(true)
  })
})
