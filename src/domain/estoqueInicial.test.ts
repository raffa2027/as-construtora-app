import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { estruturaVazia } from '@/domain/estrutura'
import { estoqueDaObra } from '@/domain/estoque'
import { aprovarEstoqueInicial, cancelarTransferencia, reenviarTransferencia, devolverEstoqueInicial, estoqueInicialParaAprovar, excluirEstoqueInicial, lancarEstoqueInicial, ultimoPrecoDoMaterial } from '@/domain/estoqueInicial'
import { salvarMaterial } from '@/domain/pedidos'
import { htmlDoResumo, resumoDeDespesas } from '@/domain/resumoDespesas'
import type { BaseDados, Relogio } from '@/domain/tipos'

let contador = 0
const relogio: Relogio = { novoId: () => `id-${++contador}`, agora: () => '2026-12-10T12:00:00Z' }

function cenario() {
  const inicial = criarBaseInicial()
  const obra = {
    id: 'o1', nome: 'Obra Nova', endereco: '', cidade: '', uf: '', status: 'EM EXECUÇÃO' as const, inicio: null, previsaoTermino: null, dataRealTermino: null,
    dataFinalizacaoEmpreendimento: null, dataInicioVendas: null, areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '',
    dataPesosDefinidos: null, campos: [], estrutura: estruturaVazia(),
  }
  const modelo = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const eng = { ...modelo, id: 'eng', nome: 'Eng', administradorGeral: false, perfilId: perfil.id, obraIds: ['o1'] }
  // No app essa categoria vem da migração 0027.
  const material = { id: 'cat-pedidos-de-compra', grupoId: 'gd-materiais', nome: 'Pedidos de compra' } as BaseDados['categoriasDespesa'][number]
  const grupo = { id: 'gd-materiais', nome: 'Compra de materiais', ordem: 1, uso: 'obra' } as unknown as BaseDados['gruposDespesa'][number]
  const base: BaseDados = { ...inicial, usuarios: [...inicial.usuarios, eng], obras: [obra], categoriasDespesa: [...inicial.categoriasDespesa.filter((item) => item.id !== material.id), material], gruposDespesa: [...inicial.gruposDespesa.filter((item) => item.id !== grupo.id), grupo] }
  const m = salvarMaterial(base, modelo.id, { nome: 'Cimento', unidade: 'SC', codigoSinapi: '' }, relogio)
  if (!m.ok) throw new Error(m.erro)
  return { base: m.base, admin: modelo.id, eng: 'eng', material: m.id! }
}

describe('transferência de estoque', () => {
  it('o engenheiro pede, nada muda no saldo, e o administrador aprova com o valor médio', () => {
    const { base, admin, eng, material } = cenario()
    const pedido = lancarEstoqueInicial(base, eng, 'o1', { materialId: material, quantidade: 30, valorUnitario: null, data: '2026-12-10', origem: 'sobra da obra X' }, relogio)
    if (!pedido.ok) throw new Error(pedido.erro)
    expect(estoqueDaObra(pedido.base, 'o1').saldos).toHaveLength(0)
    expect(resumoDeDespesas(pedido.base, 'o1', '').pago).toBe(0)
    expect(estoqueInicialParaAprovar(pedido.base, admin)).toHaveLength(1)
    expect(estoqueInicialParaAprovar(pedido.base, eng)).toHaveLength(0)
    expect(aprovarEstoqueInicial(pedido.base, eng, pedido.id!, 30, relogio).ok).toBe(false)
    expect(aprovarEstoqueInicial(pedido.base, admin, pedido.id!, null, relogio).ok).toBe(false)
    const aprovado = aprovarEstoqueInicial(pedido.base, admin, pedido.id!, 32, relogio)
    if (!aprovado.ok) throw new Error(aprovado.erro)
    expect(estoqueDaObra(aprovado.base, 'o1').saldos[0]).toMatchObject({ quantidade: 30, valor: 960, precoMedio: 32 })
    expect(estoqueDaObra(aprovado.base, 'o1').movimentos[0]).toMatchObject({ tipo: 'entrada', origem: 'sobra da obra X' })
    // já conta como custo de material da obra
    expect(resumoDeDespesas(aprovado.base, 'o1', '').pago).toBe(960)
  })

  it('exige valor maior que zero e a obra de origem', () => {
    const { base, admin, material } = cenario()
    const dados = { materialId: material, quantidade: 10, valorUnitario: 30, data: '2026-12-10', origem: 'Obra X' }
    expect(lancarEstoqueInicial(base, admin, 'o1', { ...dados, valorUnitario: null }, relogio).ok).toBe(false)
    expect(lancarEstoqueInicial(base, admin, 'o1', { ...dados, valorUnitario: 0 }, relogio).ok).toBe(false)
    expect(lancarEstoqueInicial(base, admin, 'o1', { ...dados, origem: '' }, relogio).ok).toBe(false)
    expect(lancarEstoqueInicial(base, admin, 'o1', { ...dados, obraOrigemId: 'o1' }, relogio).ok).toBe(false)
    const outra = { ...base.obras[0]!, id: 'o2', nome: 'Obra Antiga' }
    const feito = lancarEstoqueInicial({ ...base, obras: [...base.obras, outra] }, admin, 'o1', { ...dados, origem: '', obraOrigemId: 'o2' }, relogio)
    if (!feito.ok) throw new Error(feito.erro)
    expect(feito.base.entradasEstoque[0]).toMatchObject({ origem: 'Obra Antiga', obraOrigemId: 'o2' })
    const linhas = resumoDeDespesas(feito.base, 'o1', '').grupos.flatMap((grupo) => grupo.categorias)
    expect(linhas).toEqual([expect.objectContaining({ nome: 'Transferência de estoque', pago: 300 })])
    expect(htmlDoResumo(feito.base, 'o1', '', '2026-12-10')).toContain('Obra Antiga')
  })

  it('devolve com motivo, valida quantidade e data, e só o engenheiro da obra pede', () => {
    const { base, admin, eng, material } = cenario()
    const pedido = lancarEstoqueInicial(base, eng, 'o1', { materialId: material, quantidade: 5, valorUnitario: 30, data: '2026-12-10', origem: 'Obra X' }, relogio)
    if (!pedido.ok) throw new Error(pedido.erro)
    expect(devolverEstoqueInicial(pedido.base, admin, pedido.id!, '', relogio).ok).toBe(false)
    const devolvido = devolverEstoqueInicial(pedido.base, admin, pedido.id!, 'Conferir a contagem', relogio)
    if (!devolvido.ok) throw new Error(devolvido.erro)
    expect(devolvido.base.entradasEstoque[0]).toMatchObject({ situacao: 'devolvida', motivo: 'Conferir a contagem' })
    expect(aprovarEstoqueInicial(devolvido.base, admin, pedido.id!, 30, relogio).ok).toBe(false)
    expect(lancarEstoqueInicial(base, eng, 'o1', { materialId: material, quantidade: 0, valorUnitario: 1, data: '2026-12-10', origem: 'Obra X' }, relogio).ok).toBe(false)
    expect(lancarEstoqueInicial(base, eng, 'o1', { materialId: material, quantidade: 1, valorUnitario: 1, data: '', origem: 'Obra X' }, relogio).ok).toBe(false)
    const fora = { ...base, usuarios: base.usuarios.map((u) => (u.id === 'eng' ? { ...u, obraIds: [] } : u)) }
    expect(lancarEstoqueInicial(fora, eng, 'o1', { materialId: material, quantidade: 1, valorUnitario: 1, data: '2026-12-10', origem: 'Obra X' }, relogio).ok).toBe(false)
  })

  it('gera alerta para o administrador e exclui só o que não foi usado', () => {
    const { base, admin, eng, material } = cenario()
    const pedido = lancarEstoqueInicial(base, eng, 'o1', { materialId: material, quantidade: 5, valorUnitario: 30, data: '2026-12-10', origem: 'Obra X' }, relogio)
    if (!pedido.ok) throw new Error(pedido.erro)
    const usuario = pedido.base.usuarios.find((u) => u.id === admin)!
    const perfil = pedido.base.perfis.find((p) => p.id === usuario.perfilId)!
    expect(alertasDoUsuario(pedido.base, usuario, perfil, '2026-12-10').some((a) => a.id === `estoque-inicial-${pedido.id}`)).toBe(true)
    const aprovado = aprovarEstoqueInicial(pedido.base, admin, pedido.id!, 30, relogio)
    if (!aprovado.ok) throw new Error(aprovado.erro)
    expect(excluirEstoqueInicial(aprovado.base, eng, pedido.id!).ok).toBe(false)
    const excluido = excluirEstoqueInicial(aprovado.base, admin, pedido.id!)
    expect(excluido.ok).toBe(true)
    expect(ultimoPrecoDoMaterial(base, material)).toBeNull()
  })

  it('quem pediu responde e reenvia o devolvido, ou cancela; os outros não', () => {
    const { base, admin, eng, material } = cenario()
    const dados = { materialId: material, quantidade: 5, valorUnitario: 30, data: '2026-12-10', origem: 'Obra X' }
    const pedido = lancarEstoqueInicial(base, eng, 'o1', dados, relogio)
    if (!pedido.ok) throw new Error(pedido.erro)
    expect(reenviarTransferencia(pedido.base, eng, pedido.id!, dados, 'resposta', relogio).ok).toBe(false)
    const devolvido = devolverEstoqueInicial(pedido.base, admin, pedido.id!, 'São 5 mesmo?', relogio)
    if (!devolvido.ok) throw new Error(devolvido.erro)
    expect(reenviarTransferencia(devolvido.base, admin, pedido.id!, dados, 'resposta', relogio).ok).toBe(false)
    expect(reenviarTransferencia(devolvido.base, eng, pedido.id!, dados, '', relogio).ok).toBe(false)
    const reenviado = reenviarTransferencia(devolvido.base, eng, pedido.id!, { ...dados, quantidade: 8 }, 'São 8', relogio)
    if (!reenviado.ok) throw new Error(reenviado.erro)
    expect(reenviado.base.entradasEstoque).toHaveLength(1)
    expect(reenviado.base.entradasEstoque[0]).toMatchObject({ situacao: 'pendente', quantidade: 8 })
    expect(reenviado.base.entradasEstoque[0]!.motivo).toBeUndefined()
    expect(reenviado.base.entradasEstoque[0]!.historico!.map((passo) => passo.texto)).toEqual(['São 5 mesmo?', 'São 8'])
    expect(cancelarTransferencia(reenviado.base, admin, pedido.id!).ok).toBe(false)
    const cancelado = cancelarTransferencia(reenviado.base, eng, pedido.id!)
    if (!cancelado.ok) throw new Error(cancelado.erro)
    expect(estoqueInicialParaAprovar(cancelado.base, admin)).toHaveLength(0)
    expect(estoqueDaObra(cancelado.base, 'o1').saldos).toHaveLength(0)
  })
})
