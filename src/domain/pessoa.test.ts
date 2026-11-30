import { describe, expect, it } from 'vitest'
import { camposDoCadastro, cnpjValido, cpfValido, dadosParaPagamento, nomeExibicaoPessoa, rascunhoVazio, validarPessoa } from '@/domain/pessoa'
import type { PapelPessoa } from '@/domain/tipos'

function ids(tipo: 'PF' | 'MEI' | 'EMPRESA', papeis: PapelPessoa[]) {
  return camposDoCadastro(tipo, papeis).map((campo) => campo.id)
}

describe('formulário adaptável de pessoa', () => {
  it('pessoa física pede nome e CPF e não pede dados de empresa', () => {
    const campos = ids('PF', ['MATERIAL'])
    expect(campos).toEqual(expect.arrayContaining(['nome', 'cpf', 'pix', 'banco', 'agencia', 'conta']))
    expect(campos).not.toEqual(expect.arrayContaining(['razaoSocial', 'nomeFantasia', 'cnpj', 'inscricao']))
    expect(camposDoCadastro('PF', ['EMPREITEIRO']).find((campo) => campo.id === 'usuarioId')).toBeUndefined()
  })

  it('MEI e empresa pedem razão social, nome fantasia, CNPJ e inscrição opcional', () => {
    for (const tipo of ['MEI', 'EMPRESA'] as const) {
      const campos = camposDoCadastro(tipo, ['PRESTADOR'])
      expect(campos.map((campo) => campo.id)).toEqual(expect.arrayContaining(['razaoSocial', 'nomeFantasia', 'cnpj', 'inscricao', 'pix', 'banco', 'agencia', 'conta']))
      expect(campos.find((campo) => campo.id === 'inscricao')?.obrigatorio).toBe(false)
      expect(campos.find((campo) => campo.id === 'cnpj')?.obrigatorio).toBe(true)
      expect(campos.map((campo) => campo.id)).not.toContain('cpf')
    }
  })

  it('Pix e dados bancários entram em qualquer papel e tipo', () => {
    for (const papel of ['MATERIAL', 'EMPREITEIRO', 'PRESTADOR', 'ENGENHEIRO', 'ENCARREGADO'] as const) {
      for (const tipo of ['PF', 'MEI', 'EMPRESA'] as const) {
        const campos = ids(tipo, [papel])
        expect(campos).toEqual(expect.arrayContaining(['pix', 'banco', 'agencia', 'conta']))
      }
    }
  })

  it('engenheiro e encarregado podem ter login, mas ele não é obrigatório, e a pessoa acumula papéis', () => {
    for (const papel of ['ENGENHEIRO', 'ENCARREGADO'] as const) {
      for (const tipo of ['PF', 'MEI', 'EMPRESA'] as const) {
        const campo = camposDoCadastro(tipo, [papel]).find((item) => item.id === 'usuarioId')
        expect(campo?.obrigatorio).toBe(false)
      }
    }
    const varios = validarPessoa({ ...rascunhoVazio(), nome: 'Ana Souza', cpf: '390.533.447-05', papeis: ['EMPREITEIRO', 'ENGENHEIRO'] })
    expect(varios.ok).toBe(true)
    if (varios.ok) expect(varios.valor.papeis).toEqual(['EMPREITEIRO', 'ENGENHEIRO'])
  })

  it('valida CPF, CNPJ e inscrição quando houver', () => {
    expect(cpfValido('390.533.447-05')).toBe(true)
    expect(cpfValido('111.111.111-11')).toBe(false)
    expect(cnpjValido('11.444.777/0001-61')).toBe(true)
    expect(cnpjValido('11.444.777/0001-62')).toBe(false)

    const pf = validarPessoa({ ...rascunhoVazio(), nome: 'Ana Souza', cpf: '390.533.447-05', pix: 'ana@pix' })
    expect(pf.ok).toBe(true)
    if (pf.ok) {
      expect(pf.valor.cpf).toBe('39053344705')
      expect(pf.valor.cnpj).toBe('')
      expect(pf.valor.pix).toBe('ana@pix')
    }

    const semCpf = validarPessoa({ ...rascunhoVazio(), nome: 'Ana Souza' })
    expect(semCpf.ok).toBe(false)

    const mei = validarPessoa({
      ...rascunhoVazio(),
      tipoPessoa: 'MEI',
      razaoSocial: 'Ana Souza MEI',
      nomeFantasia: 'Ana Obras',
      cnpj: '11.444.777/0001-61',
      inscricao: '',
      banco: 'Caixa',
    })
    expect(mei.ok).toBe(true)
    if (mei.ok) expect(mei.valor.nome).toBe('')

    const empresa = validarPessoa({
      ...rascunhoVazio(),
      papeis: ['ENGENHEIRO'],
      tipoPessoa: 'EMPRESA',
      razaoSocial: 'Silva Engenharia Ltda',
      nomeFantasia: 'Silva Engenharia',
      cnpj: '11.444.777/0001-61',
      usuarioId: null,
    })
    expect(empresa.ok).toBe(true)

    const empresaVinculada = validarPessoa({
      ...rascunhoVazio(),
      papeis: ['ENCARREGADO'],
      tipoPessoa: 'EMPRESA',
      razaoSocial: 'Almox Ltda',
      nomeFantasia: 'Almox',
      cnpj: '11.444.777/0001-61',
      inscricao: 'ISENTO',
      usuarioId: 'usuario-1',
    })
    expect(empresaVinculada.ok).toBe(true)
    if (empresaVinculada.ok) {
      expect(empresaVinculada.valor.inscricao).toBe('ISENTO')
      expect(nomeExibicaoPessoa(empresaVinculada.valor)).toBe('Almox')
      expect(dadosParaPagamento(empresaVinculada.valor).ok).toBe(false)
      expect(dadosParaPagamento({ ...empresaVinculada.valor, pix: 'almox@pix' }).ok).toBe(true)
    }
  })
})
