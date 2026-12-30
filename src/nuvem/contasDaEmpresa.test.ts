import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { permissoesPadrao } from '@/domain/permissoes'
import { montarBase, separarEmLinhas } from '@/nuvem/mapeamento'

const conta = (numero: string) => ({ id: 'c', apelido: 'Conta', banco: 'Caixa', agencia: '1', conta: numero, tipoConta: 'CORRENTE' })
const empresa = (dados: object) => ({ id: 'e', dados: { id: 'e', tipo: 'SPE', razaoSocial: 'SPE', cnpj: '', ...dados } })
const contasDe = (linhas: object) => montarBase({ ...separarEmLinhas(criarBaseInicial()), ...linhas }, null).empresas[0]!.contas

describe('contas bancárias da empresa em lugar separado', () => {
  it('vale o lugar novo; sem ele, o antigo; sem permissão e já apagadas, fica vazio', () => {
    const nova = { id: 'e', dados: { id: 'e', contas: [conta('NOVA')] } }
    expect(contasDe({ empresas: [empresa({ contas: [conta('ANTIGA')] })], empresas_contas: [nova] })[0]!.conta).toBe('NOVA')
    expect(contasDe({ empresas: [empresa({ contas: [conta('ANTIGA')] })], empresas_contas: [] })[0]!.conta).toBe('ANTIGA')
    expect(contasDe({ empresas: [empresa({})], empresas_contas: [] })).toEqual([])
  })

  it('administrador e financeiro têm a permissão; engenheiro e encarregado não', () => {
    expect([permissoesPadrao('admin'), permissoesPadrao('financeiro')].map((p) => p.contas_empresa.ver)).toEqual([true, true])
    expect([permissoesPadrao('engenheiro'), permissoesPadrao('encarregado')].map((p) => p.contas_empresa.ver)).toEqual([false, false])
  })
})
