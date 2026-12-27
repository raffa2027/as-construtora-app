import { describe, expect, it } from 'vitest'
import { obrasDaEmpresa, opcoesDeEmpresa } from '@/domain/empresaEscolhida'
import type { Empresa, Obra } from '@/domain/tipos'

const empresa = (id: string, tipo: Empresa['tipo']): Empresa => ({ id, tipo, razaoSocial: id, cnpj: '', contas: [] })
const obra = (id: string, empresaDeVendasId?: string) => ({ id, empresaDeVendasId }) as Obra
const empresas = [empresa('matriz', 'CONSTRUTORA'), empresa('filial', 'FILIAL_RET'), empresa('spe1', 'SPE'), empresa('spe2', 'SPE')]
const obras = [obra('convencional', 'matriz'), obra('ret', 'filial'), obra('sem'), obra('a', 'spe1'), obra('b', 'spe2')]
const ids = (escolha: string) => obrasDaEmpresa({ empresas, obras }, obras, escolha).map((item) => item.id)

describe('empresa em que se trabalha', () => {
  it('a construtora junta as suas obras, as em RET e as sem empresa; cada SPE mostra só as dela', () => {
    expect(ids('construtora')).toEqual(['convencional', 'ret', 'sem'])
    expect(ids('spe1')).toEqual(['a'])
    expect(ids('todas')).toHaveLength(5)
    expect(ids('apagada')).toHaveLength(5)
  })

  it('sem SPE não há o que escolher', () => {
    expect(opcoesDeEmpresa({ empresas: empresas.slice(0, 2), obras })).toEqual([])
    expect(opcoesDeEmpresa({ empresas, obras }).map((item) => item.valor)).toEqual(['todas', 'construtora', 'spe1', 'spe2'])
  })
})
