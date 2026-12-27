import { describe, expect, it } from 'vitest'
import { contaDaEmpresa, escolhaValida, semAdministrativoDeOutraEmpresa, obrasDaEmpresa, opcoesDeEmpresa, identificacaoDaCompra, empresasDoCadastro, documentosDaEmpresaEscolhida } from '@/domain/empresaEscolhida'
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

  it('no financeiro, cada empresa vê as contas das suas obras; o que não é de obra passa', () => {
    const daSpe = contaDaEmpresa({ empresas, obras }, 'spe1')
    expect([daSpe('a'), daSpe('ret'), daSpe('b'), daSpe(null), daSpe('')]).toEqual([true, false, false, true, true])
    expect(contaDaEmpresa({ empresas, obras }, 'matriz')('ret')).toBe(true)
  })

  it('o administrativo fica só na empresa dona; sem dona, é da construtora, e a filial nunca é dona', () => {
    const despesas = [{ id: 'antiga', obraId: null }, { id: 'daSpe', obraId: null, empresaId: 'spe1' }, { id: 'daFilial', obraId: null, empresaId: 'filial' }, { id: 'deObra', obraId: 'b' }]
    const base = { empresas, obras, despesas, contasRecorrentes: [] } as unknown as Parameters<typeof semAdministrativoDeOutraEmpresa>[0]
    const ficam = (escolha: string) => semAdministrativoDeOutraEmpresa(base, escolha).despesas.map((item) => item.id)
    expect(ficam('spe1')).toEqual(['daSpe', 'deObra'])
    expect(ficam('matriz')).toEqual(['antiga', 'daFilial', 'deObra'])
  })
})

describe('identificação da compra', () => {
  it('diz a empresa da obra e, quando outra compra, a matriz', () => {
    const empresa = (id: string, tipo: string) => ({ id, tipo, razaoSocial: id, cnpj: '', contas: [] })
    const base = { empresas: [empresa('Matriz', 'CONSTRUTORA'), empresa('Fenelon', 'SPE'), empresa('Filial', 'FILIAL_RET')] } as unknown as Parameters<typeof identificacaoDaCompra>[0]
    const obra = (empresaDeVendasId?: string) => ({ empresaDeVendasId } as Parameters<typeof identificacaoDaCompra>[1])
    expect(identificacaoDaCompra(base, obra('Fenelon'), false)).toEqual(['SPE · Fenelon'])
    expect(identificacaoDaCompra(base, obra('Filial'), false)).toEqual(['Filial RET · Filial', 'Compra pela matriz · Matriz'])
    expect(identificacaoDaCompra(base, obra(), false)).toEqual([])
  })
})

describe('cadastro de empresas visto pela escolha', () => {
  const empresa = (id: string, tipo: string, extra = {}) => ({ id, tipo, razaoSocial: id, cnpj: '', contas: [], ...extra })
  const base = { empresas: [empresa('matriz', 'CONSTRUTORA'), empresa('spe', 'SPE'), empresa('filial', 'FILIAL_RET'), empresa('velha', 'SPE', { inativa: true })], obras: [] } as unknown as Parameters<typeof empresasDoCadastro>[0]

  it('na SPE só ela, sem incluir outra', () => {
    const visto = empresasDoCadastro(base, 'spe')
    expect([visto.empresas.map((item) => item.id), visto.podeIncluir]).toEqual([['spe'], false])
  })
  it('na construtora, ela, as filiais e a inativa que não está no botão', () => {
    expect(empresasDoCadastro(base, 'matriz').empresas.map((item) => item.id)).toEqual(['matriz', 'filial', 'velha'])
  })
})

describe('documentos por empresa', () => {
  it('cada uma vê os seus; o antigo, sem empresa, é da construtora', () => {
    const documentos = [{ id: 'antigo' }, { id: 'daSpe', empresaId: 'spe1' }, { id: 'daMatriz', empresaId: 'matriz' }]
    const ver = (escolha: string) => documentosDaEmpresaEscolhida({ empresas, obras }, escolha, documentos).map((item) => item.id)
    expect(ver('matriz')).toEqual(['antigo', 'daMatriz'])
    expect(ver('spe1')).toEqual(['daSpe'])
    expect(ver('spe2')).toEqual([])
  })
})
