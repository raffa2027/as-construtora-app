import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { empresaQueMovimenta,
  configuracaoDeVendas, definirEmpresaAtiva, enderecoDaEmpresa, definirEmpresaDaObra, empresasAtivas, rotuloDaContaParaEscolher, excluirEmpresa, rotuloDaConta, salvarConfiguracaoDeVendas, salvarEmpresa, usoDaEmpresa,
  comarcaDaObra, credorPadraoDoExtra, honorariosDoContrato, obraDaSpe,
} from '@/domain/empresas'
import { atualizarObra } from '@/domain/operacoes'
import type { EntradaEmpresa } from '@/domain/empresas'
import type { Empresa, Relogio } from '@/domain/tipos'

let n = 0
const relogio: Relogio = { novoId: () => `id-${++n}`, agora: () => '2026-12-10T12:00:00.000Z' }

function cenario() {
  const base = criarBaseInicial()
  const admin = base.usuarios.find((u) => u.administradorGeral)!
  const outro = { ...admin, id: 'outro', administradorGeral: false }
  return { base: { ...base, usuarios: [...base.usuarios, outro], obras: [{ id: 'o1', nome: 'Obra', endereco: '', cidade: 'Luziânia', uf: 'GO', status: 'EM EXECUÇÃO' as const, inicio: null, previsaoTermino: null, dataRealTermino: null, dataFinalizacaoEmpreendimento: null, dataInicioVendas: null, areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '', dataPesosDefinidos: null, campos: [], estrutura: { blocos: [], subsolos: 0, andares: 0, cobertura: false, andaresExtras: [] } }] }, admin: admin.id, outro: outro.id }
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
    expect(rotuloDaContaParaEscolher({ ...conta, tipoConta: 'CORRENTE' })).toBe('Banco Caixa · agência 1234 · conta corrente 5678-9')
    expect(rotuloDaContaParaEscolher({ ...conta, tipoConta: 'CORRENTE', codigoBanco: '104', banco: 'Caixa Econômica Federal' })).toBe('Banco 104 · Caixa Econômica Federal · agência 1234 · conta corrente 5678-9')
    expect(rotuloDaContaParaEscolher({ ...conta, tipoConta: 'CORRENTE', codigoBanco: '104', banco: '' })).toBe('Banco 104 · agência 1234 · conta corrente 5678-9')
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
  it('honorários (padrão 20%) e comarca padrão, com a comarca da obra por cima', () => {
    const { base, admin } = cenario()
    expect(honorariosDoContrato(base)).toBe(20)
    expect(comarcaDaObra(base, { cidade: 'Goiânia' })).toBe('Goiânia')
    expect(salvarConfiguracaoDeVendas(base, admin, { jurosMensalPercentual: null, multaPercentual: null, honorariosPercentual: 150 }).ok).toBe(false)
    const r = salvarConfiguracaoDeVendas(base, admin, { jurosMensalPercentual: null, multaPercentual: null, honorariosPercentual: 15, comarcaPadrao: ' Aparecida de Goiânia ' })
    if (!r.ok) throw new Error(r.erro)
    expect(honorariosDoContrato(r.base)).toBe(15)
    expect(comarcaDaObra(r.base, { cidade: 'Goiânia' })).toBe('Aparecida de Goiânia')
    expect(comarcaDaObra(r.base, { cidade: 'Goiânia', comarca: 'Anápolis' })).toBe('Anápolis')
    // salvar só juros e multa não perde honorários nem comarca
    const so = salvarConfiguracaoDeVendas(r.base, admin, { jurosMensalPercentual: 1, multaPercentual: 2 })
    if (!so.ok) throw new Error(so.erro)
    expect(honorariosDoContrato(so.base)).toBe(15)
    expect(comarcaDaObra(so.base, { cidade: 'X' })).toBe('Aparecida de Goiânia')
  })
  it('o credor padrão do valor extra: filial do RET usa a construtora; SPE fica com ela mesma', () => {
    const emp = (id: string, tipo: 'CONSTRUTORA' | 'SPE' | 'FILIAL_RET', inativa = false) => ({ id, tipo, razaoSocial: id, cnpj: '11222333000181', contas: [], inativa }) as never
    const base = { empresas: [emp('c1', 'CONSTRUTORA'), emp('s1', 'SPE'), emp('f1', 'FILIAL_RET')] }
    expect(credorPadraoDoExtra(base, { empresaDeVendasId: 'f1' })).toBe('c1')
    expect(credorPadraoDoExtra(base, { empresaDeVendasId: 's1' })).toBe('s1')
    expect(credorPadraoDoExtra(base, {})).toBeNull()
    // duas construtoras ativas: não adivinha, fica com a filial
    expect(credorPadraoDoExtra({ empresas: [...base.empresas, emp('c2', 'CONSTRUTORA')] }, { empresaDeVendasId: 'f1' })).toBe('f1')
    // construtora inativa não conta
    expect(credorPadraoDoExtra({ empresas: [emp('c1', 'CONSTRUTORA', true), emp('f1', 'FILIAL_RET')] }, { empresaDeVendasId: 'f1' })).toBe('f1')
  })
})

describe('endereço e vínculo', () => {
  it('guarda o endereço da sede e valida UF e CEP', () => {
    const { base, admin } = cenario()
    expect(salvarEmpresa(base, admin, entrada({ uf: 'XX' }), relogio).ok).toBe(false)
    expect(salvarEmpresa(base, admin, entrada({ cep: '123' }), relogio).ok).toBe(false)
    const r = salvarEmpresa(base, admin, entrada({ logradouro: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Luziânia', uf: 'go', cep: '72800-000' }), relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(enderecoDaEmpresa(r.base.empresas[0]!)).toBe('Rua A, 10, Centro, Luziânia-GO, CEP 72800-000')
  })

  it('editar a obra não perde a empresa que vende', () => {
    const { base, admin } = cenario()
    const r = salvarEmpresa(base, admin, entrada(), relogio)
    if (!r.ok) throw new Error(r.erro)
    const ligada = definirEmpresaDaObra(r.base, admin, 'o1', r.id!)
    if (!ligada.ok) throw new Error(ligada.erro)
    const obra = ligada.base.obras[0]!
    const editada = atualizarObra(ligada.base, admin, 'o1', {
      nome: obra.nome, endereco: 'Rua B', numero: '5', quadra: 'C-8', lote: '36', bairro: 'Jardim', cep: '72800-000', cidade: obra.cidade, uf: 'GO', status: obra.status,
      inicio: '', previsaoTermino: '', dataInicioVendas: '', areaTotal: '', capitalInvestido: '', engenheiroId: null, observacoes: '', campos: [],
      estrutura: { blocos: [], subsolos: '0', andares: '0', cobertura: false, andaresExtras: [] }, equipeIds: [],
    })
    if (!editada.ok) throw new Error(editada.erro)
    expect(editada.base.obras[0]).toMatchObject({ empresaDeVendasId: r.id, quadra: 'C-8', lote: '36', cep: '72800000' })
  })
})

describe('quem compra e recebe pela obra', () => {
  const empresa = (id: string, tipo: Empresa['tipo']): Empresa => ({ id, tipo, razaoSocial: id, cnpj: '', contas: [] })
  const obra = (empresaDeVendasId: string, matrizId?: string) => ({ empresaDeVendasId, matrizId })

  it('na filial do RET é a matriz; nas demais, a própria empresa da obra', () => {
    const base = { empresas: [empresa('matriz', 'CONSTRUTORA'), empresa('filial', 'FILIAL_RET'), empresa('spe', 'SPE')] }
    expect(empresaQueMovimenta(base, obra('filial'))?.id).toBe('matriz')
    expect(empresaQueMovimenta(base, obra('spe'))?.id).toBe('spe')
  })

  it('com duas construtoras vale a escolhida; sem escolha, nenhuma', () => {
    const base = { empresas: [empresa('a', 'CONSTRUTORA'), empresa('b', 'CONSTRUTORA'), empresa('filial', 'FILIAL_RET')] }
    expect(empresaQueMovimenta(base, obra('filial'))).toBeNull()
    expect(empresaQueMovimenta(base, obra('filial', 'b'))?.id).toBe('b')
  })
})

describe('uma SPE, uma obra', () => {
  it('a SPE que já tem obra não aceita outra; a construtora aceita', () => {
    const empresa = (id: string, tipo: Empresa['tipo']): Empresa => ({ id, tipo, razaoSocial: id, cnpj: '', contas: [] })
    const base = { empresas: [empresa('spe', 'SPE'), empresa('matriz', 'CONSTRUTORA')], obras: [{ id: 'a', empresaDeVendasId: 'spe' }, { id: 'm', empresaDeVendasId: 'matriz' }] } as unknown as Parameters<typeof obraDaSpe>[0]
    expect(obraDaSpe(base, 'spe', 'b')?.id).toBe('a')
    expect(obraDaSpe(base, 'spe', 'a')).toBeNull()
    expect(obraDaSpe(base, 'matriz', 'b')).toBeNull()
  })
})
