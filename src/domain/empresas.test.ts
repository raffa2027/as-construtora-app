import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import {
  configuracaoDeVendas, definirEmpresaAtiva, definirEmpresaDaObra, empresasAtivas, excluirEmpresa, rotuloDaConta, salvarConfiguracaoDeVendas, salvarEmpresa, usoDaEmpresa,
} from '@/domain/empresas'
import type { EntradaEmpresa } from '@/domain/empresas'
import type { Relogio } from '@/domain/tipos'

let n = 0
const relogio: Relogio = { novoId: () => `id-${++n}`, agora: () => '2026-12-10T12:00:00.000Z' }

function cenario() {
  const base = criarBaseInicial()
  const admin = base.usuarios.find((u) => u.administradorGeral)!
  const outro = { ...admin, id: 'outro', administradorGeral: false }
  return { base: { ...base, usuarios: [...base.usuarios, outro], obras: [{ ...base.obras[0]!, id: 'o1' }] }, admin: admin.id, outro: outro.id }
}

const entrada = (extra: Partial<EntradaEmpresa> = {}): EntradaEmpresa => ({
  tipo: 'SPE', razaoSocial: 'SPE Tabata Ltda', cnpj: '11.222.333/0001-81',
  contas: [{ apelido: 'Conta SPE', banco: 'Caixa', agencia: '1234', conta: '5678-9', tipoConta: 'CORRENTE', pix: '' }], ...extra,
})

describe('cadastro de empresas', () => {
  it('só o administrador cadastra; confere razão social, CNPJ e contas', () => {
    const { base, admin, outro } = cenario()
    expect(salvarEmpresa(base, outro, entrada(), relogio).ok).toBe(false)
    expect(salvarEmpresa(base, admin, entrada({ razaoSocial: '' }), relogio).ok).toBe(false)
    expect(salvarEmpresa(base, admin, entrada({ cnpj: '11.222.333/0001-80' }), relogio).ok).toBe(false)
    expect(salvarEmpresa(base, admin, entrada({ contas: [{ apelido: '', banco: '', agencia: '', conta: '', tipoConta: 'CORRENTE', pix: '' }] }), relogio).ok).toBe(false)
    const r = salvarEmpresa(base, admin, entrada(), relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(r.base.empresas[0]).toMatchObject({ razaoSocial: 'SPE Tabata Ltda', cnpj: '11222333000181' })
    expect(r.base.empresas[0]!.contas).toHaveLength(1)
    expect(salvarEmpresa(r.base, admin, entrada(), relogio).ok).toBe(false)
  })

  it('edita mantendo as contas existentes e nomes de conta não se repetem', () => {
    const { base, admin } = cenario()
    const r = salvarEmpresa(base, admin, entrada(), relogio)
    if (!r.ok) throw new Error(r.erro)
    const empresa = r.base.empresas[0]!
    const conta = empresa.contas[0]!
    const dois = salvarEmpresa(r.base, admin, entrada({ id: empresa.id, contas: [{ ...conta, apelido: 'Conta SPE' }, { apelido: 'Outra', banco: '', agencia: '', conta: '', tipoConta: 'POUPANCA', pix: 'x@y.com' }] }), relogio)
    if (!dois.ok) throw new Error(dois.erro)
    expect(dois.base.empresas[0]!.contas[0]!.id).toBe(conta.id)
    expect(dois.base.empresas[0]!.contas).toHaveLength(2)
    expect(salvarEmpresa(r.base, admin, entrada({ id: empresa.id, contas: [conta, { ...conta, id: undefined }] }), relogio).ok).toBe(false)
    expect(rotuloDaConta(conta)).toBe('Conta SPE (Caixa ag. 1234 conta 5678-9)')
  })

  it('liga a obra a uma empresa ativa; empresa em uso só inativa', () => {
    const { base, admin, outro } = cenario()
    const r = salvarEmpresa(base, admin, entrada(), relogio)
    if (!r.ok) throw new Error(r.erro)
    const id = r.id!
    expect(definirEmpresaDaObra(r.base, outro, 'o1', id).ok).toBe(false)
    const ligada = definirEmpresaDaObra(r.base, admin, 'o1', id)
    if (!ligada.ok) throw new Error(ligada.erro)
    expect(ligada.base.obras[0]!.empresaDeVendasId).toBe(id)
    expect(usoDaEmpresa(ligada.base, id)).toBe(1)
    expect(excluirEmpresa(ligada.base, admin, id).ok).toBe(false)
    const inativa = definirEmpresaAtiva(ligada.base, admin, id, false)
    if (!inativa.ok) throw new Error(inativa.erro)
    expect(empresasAtivas(inativa.base)).toHaveLength(0)
    expect(definirEmpresaDaObra(inativa.base, admin, 'o1', id).ok).toBe(false)
    expect(excluirEmpresa(r.base, admin, id).ok).toBe(true)
  })
})

describe('configurações de vendas', () => {
  it('guarda juros e multa padrão, só o administrador', () => {
    const { base, admin, outro } = cenario()
    expect(configuracaoDeVendas(base)).toMatchObject({ jurosMensalPercentual: null, multaPercentual: null })
    expect(salvarConfiguracaoDeVendas(base, outro, { jurosMensalPercentual: 1, multaPercentual: 2 }).ok).toBe(false)
    expect(salvarConfiguracaoDeVendas(base, admin, { jurosMensalPercentual: 150, multaPercentual: 2 }).ok).toBe(false)
    const r = salvarConfiguracaoDeVendas(base, admin, { jurosMensalPercentual: 1, multaPercentual: 2 })
    if (!r.ok) throw new Error(r.erro)
    expect(configuracaoDeVendas(r.base)).toMatchObject({ jurosMensalPercentual: 1, multaPercentual: 2 })
    const de_novo = salvarConfiguracaoDeVendas(r.base, admin, { jurosMensalPercentual: 3, multaPercentual: null })
    if (!de_novo.ok) throw new Error(de_novo.erro)
    expect(de_novo.base.configuracoesVendas).toHaveLength(1)
  })
})
