import { describe, expect, it } from 'vitest'
import { CONDICOES_INICIAIS, pagamentoDaCondicao } from '@/domain/condicoesPagamento'
import { normalizarBase } from '@/dados/normalizar'
import { pedidoDePosObra } from '@/domain/pagamentosCompra'
import { lancamentosDoResumo } from '@/domain/resumoDespesas'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { removerEtapa } from '@/domain/etapas'
import { estruturaVazia } from '@/domain/estrutura'
import {
  abrirRevisaoPedido, aprovarPedidos, descartarPedido, devolverPedido, enviarPedido, definirMaterialAtivo, excluirMaterial, gruposDePedidos, itensComDesconto,
  resumoDosDestinos,
  pedidosDevolvidos, pedidosParaAprovar, problemasParaEnviarPedido, retirarEnvioPedido, salvarMaterial, salvarPedido, totaisDoPedido,
  type EntradaPedido,
} from '@/domain/pedidos'
import type { BaseDados, Etapa, ItemPedido, Pessoa, Relogio } from '@/domain/tipos'

let contador = 0
const relogio: Relogio = { novoId: () => `id-${++contador}`, agora: () => `2026-12-09T10:${String(contador % 60).padStart(2, '0')}:00Z` }

function cenario(): { base: BaseDados; admin: string; eng: string; outro: string } {
  const inicial = criarBaseInicial()
  const obra = (id: string) => ({
    id, nome: id, endereco: '', cidade: '', uf: '', status: 'EM EXECUÇÃO' as const, inicio: null, previsaoTermino: null, dataRealTermino: null,
    dataFinalizacaoEmpreendimento: null, dataInicioVendas: null, areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '',
    dataPesosDefinidos: null, campos: [], estrutura: estruturaVazia(),
  })
  const etapa = (id: string, obraId: string): Etapa => ({ id, obraId, nome: id, bloco: '', ordem: 1, peso: 50, inicio: null, previsaoTermino: null, dataConclusao: null, responsavelId: null })
  const modelo = inicial.usuarios.find((item) => item.administradorGeral)!
  const perfil = inicial.perfis.find((item) => item.codigo === 'engenheiro')!
  const eng = { ...modelo, id: 'eng', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
  const outro = { ...modelo, id: 'outro', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-2'] }
  const fornecedor: Pessoa = {
    id: 'forn', papeis: ['MATERIAL'], tipoPessoa: 'EMPRESA', nome: '', cpf: '', razaoSocial: 'Casa do Construtor', nomeFantasia: '', cnpj: '', inscricao: '',
    contato: '', pix: '', banco: '', agencia: '', conta: '', servicosOuMateriais: '', emiteNf: true, usuarioId: null,
  }
  return {
    admin: modelo.id, eng: 'eng', outro: 'outro',
    base: { ...inicial, usuarios: [...inicial.usuarios, eng, outro], obras: [obra('obra-1'), obra('obra-2')], etapas: [etapa('e1', 'obra-1'), etapa('e3', 'obra-2')], pessoas: [fornecedor] },
  }
}

function comMaterial(base: BaseDados, autor: string, nome = 'Cimento CP II', unidade = 'SC'): { base: BaseDados; id: string } {
  const r = salvarMaterial(base, autor, { nome, unidade, codigoSinapi: '' }, relogio)
  if (!r.ok) throw new Error(r.erro)
  return { base: r.base, id: r.id! }
}

const linha = (materialId: string, quantidade: number, preco: number, destino: ItemPedido['destino'] = { tipo: 'estoque' }, nome = 'Cimento CP II'): ItemPedido => ({ id: `it-${++contador}`, materialId, nome, unidade: 'SC', quantidade, precoUnitario: preco, destino })
const entrada = (itens: ItemPedido[], parcial: Partial<EntradaPedido> = {}): EntradaPedido => ({
  fornecedorId: 'forn', itens, desconto: 0, observacao: '',
  pagamento: pagamentoDaCondicao(CONDICOES_INICIAIS[0]!, Math.max(0, itens.reduce((soma, item) => soma + item.quantidade * item.precoUnitario, 0) - (parcial.desconto ?? 0)), '2026-12-01', () => 'par-1'),
  ...parcial,
})

function pedidoSalvo(base: BaseDados, autor: string, itens: ItemPedido[], parcial: Partial<EntradaPedido> = {}, obraId = 'obra-1', numero: number | null = null): BaseDados {
  const r = salvarPedido(base, autor, obraId, numero, entrada(itens, parcial), relogio)
  if (!r.ok) throw new Error(r.erro)
  return r.base
}

function aprovado(): { base: BaseDados; eng: string; admin: string; outro: string; material: string } {
  const { base, eng, admin, outro } = cenario()
  const m = comMaterial(base, eng)
  const a = pedidoSalvo(m.base, eng, [linha(m.id, 50, 32)])
  const e = enviarPedido(a, eng, a.pedidos[0]!.id, relogio)
  if (!e.ok) throw new Error(e.erro)
  const ap = aprovarPedidos(e.base, admin, [a.pedidos[0]!.id], relogio)
  if (!ap.ok) throw new Error(ap.erro)
  return { base: ap.base, eng, admin, outro, material: m.id }
}

describe('lista de materiais', () => {
  it('o engenheiro cadastra, e o mesmo nome (sem acento ou caixa) não repete', () => {
    const { base, eng } = cenario()
    const { base: com } = comMaterial(base, eng, 'Areia Média')
    expect(salvarMaterial(com, eng, { nome: '  areia media ', unidade: 'M3', codigoSinapi: '' }, relogio).ok).toBe(false)
  })

  it('exige a unidade da lista e aceita código SINAPI só com números', () => {
    const { base, eng } = cenario()
    expect(salvarMaterial(base, eng, { nome: 'Tijolo', unidade: 'galão', codigoSinapi: '' }, relogio).ok).toBe(false)
    expect(salvarMaterial(base, eng, { nome: 'Tijolo', unidade: 'UN', codigoSinapi: 'abc' }, relogio).ok).toBe(false)
    const ok = salvarMaterial(base, eng, { nome: 'Tijolo', unidade: 'UN', codigoSinapi: '7156' }, relogio)
    expect(ok.ok && ok.base.materiais[0]!.codigoSinapi).toBe('7156')
  })

  it('material em pedido não pode ser excluído', () => {
    const { base, admin, material } = aprovado()
    expect(excluirMaterial(base, admin, material).ok).toBe(false)
    const c = cenario()
    const { base: livre, id } = comMaterial(c.base, c.eng, 'Brita')
    expect(excluirMaterial(livre, c.admin, id).ok).toBe(true)
  })

  it('o engenheiro cadastra material novo, mas só o administrador corrige ou exclui um que já existe', () => {
    const { base, eng, admin } = cenario()
    const { base: com, id } = comMaterial(base, eng, 'Brita')
    expect(salvarMaterial(com, eng, { id, nome: 'Brita 1', unidade: 'M3', codigoSinapi: '' }, relogio).ok).toBe(false)
    expect(excluirMaterial(com, eng, id).ok).toBe(false)
    expect(salvarMaterial(com, admin, { id, nome: 'Brita 1', unidade: 'M3', codigoSinapi: '' }, relogio).ok).toBe(true)
  })

  it('corrigir o nome atualiza os pedidos ainda não enviados', () => {
    const { base, eng, admin } = cenario()
    const m = comMaterial(base, eng)
    const p = pedidoSalvo(m.base, eng, [linha(m.id, 1, 10)])
    const r = salvarMaterial(p, admin, { id: m.id, nome: 'Cimento CP III', unidade: 'SC', codigoSinapi: '' }, relogio)
    expect(r.ok && r.base.pedidos[0]!.itens[0]!.nome).toBe('Cimento CP III')
  })
})

describe('desconto rateado', () => {
  it('R$ 600 e R$ 400 com desconto de R$ 100: um perde 60 e o outro 40', () => {
    const itens = [linha('m', 6, 100), linha('m', 4, 100)]
    const rateio = itensComDesconto({ itens, desconto: 100 })
    expect(rateio.map((r) => r.desconto)).toEqual([60, 40])
    expect(rateio.map((r) => r.liquido)).toEqual([540, 360])
    expect(totaisDoPedido({ itens, desconto: 100 })).toEqual({ subtotal: 1000, desconto: 100, total: 900 })
  })

  it('a soma do rateio bate com o desconto mesmo com centavos quebrados', () => {
    const itens = [linha('m', 1, 10), linha('m', 1, 10), linha('m', 1, 10)]
    const rateio = itensComDesconto({ itens, desconto: 10 })
    expect(Math.round(rateio.reduce((s, r) => s + r.desconto, 0) * 100) / 100).toBe(10)
    expect(Math.round(rateio.reduce((s, r) => s + r.liquido, 0) * 100) / 100).toBe(20)
  })

  it('não aceita desconto maior que os itens nem negativo', () => {
    const { base, eng } = cenario()
    const m = comMaterial(base, eng)
    expect(salvarPedido(m.base, eng, 'obra-1', null, entrada([linha(m.id, 1, 10)], { desconto: 11 }), relogio).ok).toBe(false)
    expect(salvarPedido(m.base, eng, 'obra-1', null, entrada([linha(m.id, 1, 10)], { desconto: -1 }), relogio).ok).toBe(false)
  })
})

describe('pedido: montar, enviar e decidir', () => {
  it('cria só ao salvar, numera dentro da obra e cada item vai ao estoque ou a uma etapa da própria obra', () => {
    const { base, eng } = cenario()
    const m = comMaterial(base, eng)
    const a = pedidoSalvo(m.base, eng, [linha(m.id, 1, 10)])
    const b = pedidoSalvo(a, eng, [linha(m.id, 2, 10, { tipo: 'etapa', etapaId: 'e1' })])
    expect(b.pedidos.map((p) => p.numero)).toEqual([1, 2])
    expect(salvarPedido(b, eng, 'obra-1', null, entrada([linha(m.id, 1, 1, { tipo: 'etapa', etapaId: 'e3' })]), relogio).ok).toBe(false)
  })

  it('destino pós-obra só vale em obra concluída e entra no resumo como pós-obra', () => {
    const { base, admin } = cenario()
    const m = comMaterial(base, admin)
    expect(salvarPedido(m.base, admin, 'obra-1', null, entrada([linha(m.id, 1, 100, { tipo: 'pos_obra' })]), relogio).ok).toBe(false)
    const concluida: BaseDados = { ...m.base, obras: m.base.obras.map((o) => (o.id === 'obra-1' ? { ...o, status: 'OBRA CONCLUÍDA' as const } : o)) }
    const salvo = salvarPedido(concluida, admin, 'obra-1', null, entrada([linha(m.id, 2, 100, { tipo: 'pos_obra' })]), relogio)
    expect(salvo.ok).toBe(true)
    if (!salvo.ok) return
    expect(pedidoDePosObra(salvo.base, 'obra-1', 1)).toBe(true)
    expect(lancamentosDoResumo(salvo.base, 'obra-1').filter((item) => item.posObra)).toEqual([])
  })

  it('no mesmo pedido, um item vai para a etapa e outro para o estoque', () => {
    const { base, eng } = cenario()
    const m = comMaterial(base, eng)
    const p = pedidoSalvo(m.base, eng, [linha(m.id, 1, 10, { tipo: 'etapa', etapaId: 'e1' }, 'Ferragem'), linha(m.id, 2, 10, { tipo: 'estoque' }, 'Areia')])
    expect(p.pedidos[0]!.itens.map((i) => i.destino?.tipo)).toEqual(['etapa', 'estoque'])
    expect(resumoDosDestinos(p, p.pedidos[0]!.itens)).toBe('e1 e mais 1 destino')
    expect(resumoDosDestinos(p, [p.pedidos[0]!.itens[1]!])).toBe('Estoque da obra')
  })

  it('só o fornecedor de material serve, e o material precisa estar na lista', () => {
    const { base, eng } = cenario()
    const m = comMaterial(base, eng)
    expect(salvarPedido(m.base, eng, 'obra-1', null, entrada([linha(m.id, 1, 1)], { fornecedorId: 'nao-existe' }), relogio).ok).toBe(false)
    expect(salvarPedido(m.base, eng, 'obra-1', null, entrada([linha('fantasma', 1, 1)]), relogio).ok).toBe(false)
  })

  it('para enviar exige fornecedor, item, e em cada item destino, quantidade e preço', () => {
    const { base, eng } = cenario()
    const m = comMaterial(base, eng)
    const a = pedidoSalvo(m.base, eng, [linha(m.id, 0, 0, null)], { fornecedorId: null })
    expect(problemasParaEnviarPedido(a.pedidos[0]!).length).toBe(5)
    expect(enviarPedido(a, eng, a.pedidos[0]!.id, relogio).ok).toBe(false)
  })

  it('o administrador aprova vários de uma vez, e o engenheiro não aprova', () => {
    const { base, eng, admin } = cenario()
    const m = comMaterial(base, eng)
    let b = pedidoSalvo(m.base, eng, [linha(m.id, 1, 10)])
    b = pedidoSalvo(b, eng, [linha(m.id, 2, 10)])
    for (const p of [...b.pedidos]) {
      const e = enviarPedido(b, eng, p.id, relogio)
      if (!e.ok) throw new Error(e.erro)
      b = e.base
    }
    expect(aprovarPedidos(b, eng, b.pedidos.map((p) => p.id), relogio).ok).toBe(false)
    const ap = aprovarPedidos(b, admin, b.pedidos.map((p) => p.id), relogio)
    expect(ap.ok && ap.base.pedidos.every((p) => p.situacao === 'aprovado')).toBe(true)
  })

  it('devolver pede motivo, e o engenheiro corrige e reenvia', () => {
    const { base, eng, admin } = cenario()
    const m = comMaterial(base, eng)
    const a = pedidoSalvo(m.base, eng, [linha(m.id, 1, 10)])
    const e = enviarPedido(a, eng, a.pedidos[0]!.id, relogio)
    if (!e.ok) throw new Error(e.erro)
    expect(devolverPedido(e.base, admin, a.pedidos[0]!.id, 'x', relogio).ok).toBe(false)
    const d = devolverPedido(e.base, admin, a.pedidos[0]!.id, 'Preço acima do combinado.', relogio)
    if (!d.ok) throw new Error(d.erro)
    expect(pedidosDevolvidos(d.base, eng)).toHaveLength(1)
    expect(pedidosDevolvidos(d.base, 'outro')).toHaveLength(0)
    const corrigido = pedidoSalvo(d.base, eng, [linha(m.id, 1, 9)], {}, 'obra-1', 1)
    expect(corrigido.pedidos[0]!.situacao).toBe('em_elaboracao')
  })

  it('aguardando trava a edição; retirar o envio é só de quem enviou', () => {
    const { base, eng, admin } = cenario()
    const m = comMaterial(base, eng)
    const a = pedidoSalvo(m.base, eng, [linha(m.id, 1, 10)])
    const e = enviarPedido(a, eng, a.pedidos[0]!.id, relogio)
    if (!e.ok) throw new Error(e.erro)
    expect(salvarPedido(e.base, eng, 'obra-1', 1, entrada([linha(m.id, 5, 10)]), relogio).ok).toBe(false)
    expect(retirarEnvioPedido(e.base, admin, a.pedidos[0]!.id, relogio).ok).toBe(false)
    expect(retirarEnvioPedido(e.base, eng, a.pedidos[0]!.id, relogio).ok).toBe(true)
  })

  it('aprovado trava, e a revisão copia e substitui o aprovado só quando aprovada', () => {
    const { base, eng, admin } = aprovado()
    expect(salvarPedido(base, eng, 'obra-1', 1, entrada([linha(base.materiais[0]!.id, 1, 1)]), relogio).ok).toBe(false)
    expect(descartarPedido(base, eng, base.pedidos[0]!.id).ok).toBe(false)
    const rev = abrirRevisaoPedido(base, eng, 'obra-1', 1, relogio)
    if (!rev.ok) throw new Error(rev.erro)
    expect(rev.base.pedidos[1]!.itens).toHaveLength(1)
    expect(rev.base.pedidos[1]!.baseadoNaRevisao).toBe(1)
    expect(abrirRevisaoPedido(rev.base, eng, 'obra-1', 1, relogio).ok).toBe(false)
    const e = enviarPedido(rev.base, eng, rev.id!, relogio)
    if (!e.ok) throw new Error(e.erro)
    const ap = aprovarPedidos(e.base, admin, [rev.id!], relogio)
    if (!ap.ok) throw new Error(ap.erro)
    expect(ap.base.pedidos.map((p) => p.situacao)).toEqual(['substituido', 'aprovado'])
    expect(gruposDePedidos(ap.base, 'obra-1')[0]!.vigente?.revisao).toBe(2)
  })

  it('engenheiro de outra obra não vê nem mexe', () => {
    const { base, outro } = aprovado()
    expect(salvarPedido(base, outro, 'obra-1', 1, entrada([]), relogio).ok).toBe(false)
    expect(pedidosParaAprovar(base, outro)).toHaveLength(0)
  })

  it('etapa com pedido não pode ser excluída', () => {
    const { base, eng, admin } = cenario()
    const m = comMaterial(base, eng)
    const p = pedidoSalvo(m.base, eng, [linha(m.id, 1, 1, { tipo: 'etapa', etapaId: 'e1' })])
    expect(removerEtapa(p, admin, 'e1').ok).toBe(false)
  })
})

describe('material inativo', () => {
  it('só o administrador inativa; o inativo vai para o fim, trava envio e aprovação, e reativar libera', () => {
    const { base, eng, admin } = cenario()
    const m = comMaterial(base, eng)
    expect(definirMaterialAtivo(m.base, eng, m.id, false).ok).toBe(false)
    const p = pedidoSalvo(m.base, eng, [linha(m.id, 1, 10)])
    const enviado = enviarPedido(p, eng, p.pedidos[0]!.id, relogio)
    if (!enviado.ok) throw new Error(enviado.erro)
    const r = definirMaterialAtivo(enviado.base, admin, m.id, false)
    if (!r.ok) throw new Error(r.erro)
    expect(r.base.materiais[0]!.inativo).toBe(true)
    expect(aprovarPedidos(r.base, admin, [p.pedidos[0]!.id], relogio).ok).toBe(false)
    expect(problemasParaEnviarPedido(p.pedidos[0]!, r.base).some((x) => x.includes('inativo'))).toBe(true)
    const volta = definirMaterialAtivo(r.base, admin, m.id, true)
    if (!volta.ok) throw new Error(volta.erro)
    expect(aprovarPedidos(volta.base, admin, [p.pedidos[0]!.id], relogio).ok).toBe(true)
  })
})

describe('pedidos antigos, com o destino no pedido', () => {
  it('passam o destino do pedido para cada item', () => {
    const { base } = cenario()
    const antigo = {
      id: 'p-velho', obraId: 'obra-1', numero: 1, revisao: 1, situacao: 'aprovado', fornecedorId: 'forn', destino: { tipo: 'etapa', etapaId: 'e1' },
      itens: [{ id: 'i1', materialId: 'm', nome: 'Cimento', unidade: 'SC', quantidade: 1, precoUnitario: 1 }], desconto: 0, observacao: '',
    }
    const lida = normalizarBase({ ...base, pedidos: [antigo] } as unknown as BaseDados)
    expect(lida.pedidos[0]!.itens[0]!.destino).toEqual({ tipo: 'etapa', etapaId: 'e1' })
    expect('destino' in lida.pedidos[0]!).toBe(false)
  })
})

describe('alertas de pedido', () => {
  it('o administrador vê o pedido aguardando e o engenheiro vê o devolvido', () => {
    const { base, eng, admin } = cenario()
    const m = comMaterial(base, eng)
    const a = pedidoSalvo(m.base, eng, [linha(m.id, 1, 10)])
    const e = enviarPedido(a, eng, a.pedidos[0]!.id, relogio)
    if (!e.ok) throw new Error(e.erro)
    const quem = (b: BaseDados, id: string) => ({ usuario: b.usuarios.find((u) => u.id === id)!, perfil: b.perfis.find((p) => p.id === b.usuarios.find((u) => u.id === id)!.perfilId)! })
    const ids = (b: BaseDados, id: string) => alertasDoUsuario(b, quem(b, id).usuario, quem(b, id).perfil, '2026-12-09').map((x) => x.id).filter((x) => x.startsWith('pedido-'))
    expect(ids(e.base, admin)).toHaveLength(1)
    expect(ids(e.base, eng)).toHaveLength(0)
    const d = devolverPedido(e.base, admin, a.pedidos[0]!.id, 'Falta o desconto combinado.', relogio)
    if (!d.ok) throw new Error(d.erro)
    expect(ids(d.base, eng)).toHaveLength(1)
    expect(ids(d.base, admin)).toHaveLength(0)
  })
})
