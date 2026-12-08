import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { estruturaVazia } from '@/domain/estrutura'
import {
  abrirRevisao, aguardandoAprovacao, aprovarOrcamentos, avisosDoOrcamento, descartarOrcamento, devolverOrcamento, enviarParaAprovacao,
  itemDaSinapi, itemProprio, orcamentoAberto, orcamentoVigente, precoDoItem, problemasParaEnviar, resumoDaObra, retirarEnvio,
  salvarOrcamento, situacaoDaEtapa, totaisDoOrcamento, totalDoItem, trocarModoDoItem, type DadosDeItemSinapi,
} from '@/domain/orcamento'
import { removerEtapa } from '@/domain/etapas'
import type { BaseDados, Etapa, ItemOrcamento, Relogio } from '@/domain/tipos'

let contador = 0
const relogio: Relogio = { novoId: () => `id-${++contador}`, agora: () => `2026-12-0${Math.min(9, 1 + Math.floor(contador / 50))}T10:00:00Z` }

const alvenaria: DadosDeItemSinapi = { tipo: 'composicao', codigo: '103330', descricao: 'ALVENARIA DE VEDAÇÃO', unidade: 'M2', preco: 111.51, material: 56.44, maoDeObra: 54.15, equipamento: 0.5, outros: 0 }
const cimento: DadosDeItemSinapi = { tipo: 'insumo', codigo: '1379', descricao: 'CIMENTO PORTLAND', unidade: 'KG', preco: 0.8, material: 0.8, maoDeObra: 0, equipamento: 0, outros: 0 }
const pedreiro: DadosDeItemSinapi = { tipo: 'insumo', codigo: '88309', descricao: 'PEDREIRO', unidade: 'H', preco: 25, material: 0, maoDeObra: 25, equipamento: 0, outros: 0 }

function item(dados: DadosDeItemSinapi, quantidade: number, modo?: 'sem_mao_de_obra' | 'com_mao_de_obra'): ItemOrcamento {
  const r = itemDaSinapi(dados, '2026-10', quantidade, `i-${++contador}`, modo)
  if (!r.ok) throw new Error(r.erro)
  return r.item
}

function cenario(): { base: BaseDados; admin: string; eng: string; outro: string } {
  const inicial = criarBaseInicial()
  const etapa = (id: string, nome: string, obraId: string): Etapa => ({ id, obraId, nome, bloco: '', ordem: 1, peso: 50, inicio: null, previsaoTermino: null, dataConclusao: null, responsavelId: null })
  const obra = (id: string) => ({
    id, nome: id, endereco: '', cidade: '', uf: '', status: 'EM EXECUÇÃO' as const, inicio: null, previsaoTermino: null, dataRealTermino: null,
    dataFinalizacaoEmpreendimento: null, dataInicioVendas: null, areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '',
    dataPesosDefinidos: null, campos: [], estrutura: estruturaVazia(),
  })
  const modelo = inicial.usuarios.find((item) => item.administradorGeral)!
  const perfil = inicial.perfis.find((item) => item.codigo === 'engenheiro')!
  const eng = { ...modelo, id: 'eng', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
  const outro = { ...modelo, id: 'outro', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-2'] }
  return {
    admin: modelo.id, eng: 'eng', outro: 'outro',
    base: { ...inicial, usuarios: [...inicial.usuarios, eng, outro], obras: [obra('obra-1'), obra('obra-2')], etapas: [etapa('e1', 'Fundação', 'obra-1'), etapa('e2', 'Pintura', 'obra-1'), etapa('e3', 'Telhado', 'obra-2')] },
  }
}

function salvo(base: BaseDados, autor: string, etapaId: string, itens: ItemOrcamento[], empreitada = 0): BaseDados {
  const r = salvarOrcamento(base, autor, etapaId, { itens, empreitada }, relogio)
  if (!r.ok) throw new Error(r.erro)
  return r.base
}
function aprovado(base: BaseDados, eng: string, admin: string, etapaId: string, itens: ItemOrcamento[], empreitada = 0): BaseDados {
  const a = salvo(base, eng, etapaId, itens, empreitada)
  const e = enviarParaAprovacao(a, eng, orcamentoAberto(a, etapaId)!.id, relogio)
  if (!e.ok) throw new Error(e.erro)
  const p = aprovarOrcamentos(e.base, admin, [orcamentoAberto(e.base, etapaId)!.id], relogio)
  if (!p.ok) throw new Error(p.erro)
  return p.base
}

describe('preços e totais', () => {
  it('a composição entra sem mão de obra por padrão e dá para trocar sem consultar a tabela', () => {
    const sem = item(alvenaria, 10)
    expect(sem.modo).toBe('sem_mao_de_obra')
    expect(precoDoItem(sem)).toBe(56.44)
    expect(totalDoItem(sem)).toBe(564.4)
    const com = trocarModoDoItem(sem, 'com_mao_de_obra')
    expect(precoDoItem(com)).toBe(111.51)
    expect(totalDoItem(com)).toBe(1115.1)
  })

  it('insumo usa o preço inteiro e o item próprio usa o preço digitado', () => {
    expect(totalDoItem(item(cimento, 100))).toBe(80)
    const proprio = itemProprio({ id: 'p', descricao: 'Portão', unidade: 'UN', quantidade: 2, preco: 1500.5, tipoCusto: 'material' })
    expect(totalDoItem(proprio)).toBe(3001)
  })

  it('item sem preço no mês não entra', () => {
    expect(itemDaSinapi({ ...cimento, preco: null }, '2026-10', 1, 'x').ok).toBe(false)
  })

  it('separa material, mão de obra, empreitada e próprios, e a soma fecha', () => {
    const itens = [
      item(alvenaria, 10, 'com_mao_de_obra'), // 1115,10 = 564,40 material + 541,50 mão de obra + resto
      item(cimento, 100), // 80 material
      item(pedreiro, 8), // 200 mão de obra
      itemProprio({ id: 'p', descricao: 'Portão', unidade: 'UN', quantidade: 1, preco: 900, tipoCusto: 'material' }),
    ]
    const t = totaisDoOrcamento({ itens, empreitada: 3000 })
    expect(t.materialSinapi).toBe(644.4)
    expect(t.maoDeObraSinapi).toBe(741.5)
    expect(t.proprios).toBe(900)
    expect(t.empreitada).toBe(3000)
    expect(t.outrosSinapi).toBe(9.2) // 1115,10 - 564,40 - 541,50
    expect(t.total).toBe(5295.1)
    expect(Math.round((t.materialSinapi + t.maoDeObraSinapi + t.outrosSinapi + t.empreitada + t.proprios) * 100) / 100).toBe(t.total)
  })

  it('avisa quando há mão de obra da SINAPI e empreitada ao mesmo tempo', () => {
    expect(avisosDoOrcamento({ itens: [item(alvenaria, 1, 'com_mao_de_obra')], empreitada: 100 })).toHaveLength(1)
    expect(avisosDoOrcamento({ itens: [item(alvenaria, 1)], empreitada: 100 })).toHaveLength(0)
    expect(avisosDoOrcamento({ itens: [item(alvenaria, 1, 'com_mao_de_obra')], empreitada: 0 })).toHaveLength(0)
  })

  it('o preço do mês fica congelado no item', () => {
    const antigo = item(alvenaria, 1)
    const novo = item({ ...alvenaria, material: 70 }, 1)
    expect(precoDoItem(antigo)).toBe(56.44)
    expect(precoDoItem(novo)).toBe(70)
    expect(antigo.mes).toBe('2026-10')
  })
})

describe('salvar e enviar', () => {
  it('o engenheiro salva rascunho, inclusive com quantidade zerada, e a etapa fica em elaboração', () => {
    const { base, eng } = cenario()
    expect(situacaoDaEtapa(base, 'e1')).toBe('sem_orcamento')
    const salvoBase = salvo(base, eng, 'e1', [item(cimento, 0)])
    expect(situacaoDaEtapa(salvoBase, 'e1')).toBe('em_elaboracao')
    expect(salvoBase.orcamentos[0]!.revisao).toBe(1)
  })

  it('salvar de novo atualiza a mesma revisão', () => {
    const { base, eng } = cenario()
    const a = salvo(base, eng, 'e1', [item(cimento, 1)])
    const b = salvo(a, eng, 'e1', [item(cimento, 2), item(pedreiro, 1)])
    expect(b.orcamentos).toHaveLength(1)
    expect(b.orcamentos[0]!.itens).toHaveLength(2)
  })

  it('o engenheiro não mexe na etapa de uma obra em que não atua', () => {
    const { base, outro } = cenario()
    expect(salvarOrcamento(base, outro, 'e1', { itens: [], empreitada: 0 }, relogio).ok).toBe(false)
    expect(salvarOrcamento(base, outro, 'e3', { itens: [], empreitada: 0 }, relogio).ok).toBe(true)
  })

  it('barra dados sem sentido ao salvar', () => {
    const { base, eng } = cenario()
    const tenta = (itens: ItemOrcamento[], empreitada = 0) => salvarOrcamento(base, eng, 'e1', { itens, empreitada }, relogio)
    expect(tenta([item(cimento, -1)]).ok).toBe(false)
    expect(tenta([], -5).ok).toBe(false)
    const repetido = item(cimento, 1)
    expect(tenta([repetido, repetido]).ok).toBe(false)
    expect(tenta([{ ...item(cimento, 1), descricao: '  ' }]).ok).toBe(false)
    expect(tenta([itemProprio({ id: 'p', descricao: 'X', unidade: 'UN', quantidade: 1, preco: -1, tipoCusto: 'material' })]).ok).toBe(false)
  })

  it('só envia com item, quantidade e preço', () => {
    const { base, eng } = cenario()
    const vazio = salvo(base, eng, 'e1', [])
    expect(enviarParaAprovacao(vazio, eng, vazio.orcamentos[0]!.id, relogio).ok).toBe(false)
    const zerado = salvo(base, eng, 'e1', [item(cimento, 0)])
    expect(enviarParaAprovacao(zerado, eng, zerado.orcamentos[0]!.id, relogio).ok).toBe(false)
    const semMaterial = salvo(base, eng, 'e1', [item({ ...alvenaria, material: 0 }, 5)])
    const r = enviarParaAprovacao(semMaterial, eng, semMaterial.orcamentos[0]!.id, relogio)
    expect(r.ok).toBe(false)
    expect(problemasParaEnviar(semMaterial.orcamentos[0]!).join(' ')).toContain('parte de material')
    const bom = salvo(base, eng, 'e1', [item(cimento, 10)])
    expect(enviarParaAprovacao(bom, eng, bom.orcamentos[0]!.id, relogio).ok).toBe(true)
  })

  it('enviado fica travado, e o engenheiro retira o envio antes da decisão', () => {
    const { base, eng } = cenario()
    const a = salvo(base, eng, 'e1', [item(cimento, 10)])
    const e = enviarParaAprovacao(a, eng, a.orcamentos[0]!.id, relogio)
    if (!e.ok) throw new Error(e.erro)
    expect(situacaoDaEtapa(e.base, 'e1')).toBe('aguardando')
    expect(e.base.orcamentos[0]!.enviadoPorId).toBe(eng)
    expect(aguardandoAprovacao(e.base)).toHaveLength(1)
    expect(salvarOrcamento(e.base, eng, 'e1', { itens: [], empreitada: 0 }, relogio).ok).toBe(false)
    const r = retirarEnvio(e.base, eng, e.base.orcamentos[0]!.id, relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(situacaoDaEtapa(r.base, 'e1')).toBe('em_elaboracao')
    expect(aguardandoAprovacao(r.base)).toHaveLength(0)
    expect(salvarOrcamento(r.base, eng, 'e1', { itens: [item(cimento, 3)], empreitada: 0 }, relogio).ok).toBe(true)
  })

  it('não retira o envio de um orçamento que já foi decidido', () => {
    const { base, eng, admin } = cenario()
    const ap = aprovado(base, eng, admin, 'e1', [item(cimento, 10)])
    expect(retirarEnvio(ap, eng, ap.orcamentos[0]!.id, relogio).ok).toBe(false)
  })
})

describe('aprovação', () => {
  function enviado(base: BaseDados, eng: string, etapaId: string, itens = [item(cimento, 10)]): BaseDados {
    const a = salvo(base, eng, etapaId, itens)
    const e = enviarParaAprovacao(a, eng, orcamentoAberto(a, etapaId)!.id, relogio)
    if (!e.ok) throw new Error(e.erro)
    return e.base
  }

  it('o engenheiro não aprova nem devolve', () => {
    const { base, eng } = cenario()
    const e = enviado(base, eng, 'e1')
    const id = e.orcamentos[0]!.id
    expect(aprovarOrcamentos(e, eng, [id], relogio).ok).toBe(false)
    expect(devolverOrcamento(e, eng, id, 'Refazer a conta.', relogio).ok).toBe(false)
  })

  it('o administrador aprova vários de uma vez, e a obra soma as etapas aprovadas', () => {
    const { base, eng, admin } = cenario()
    const um = enviado(base, eng, 'e1', [item(cimento, 100)])
    const dois = enviado(um, eng, 'e2', [item(cimento, 50)])
    const ids = dois.orcamentos.map((o) => o.id)
    const r = aprovarOrcamentos(dois, admin, ids, relogio)
    if (!r.ok) throw new Error(r.erro)
    const resumo = resumoDaObra(r.base, 'obra-1')
    expect(resumo.etapasOrcadas).toBe(2)
    expect(resumo.etapasTotal).toBe(2)
    expect(resumo.totalAprovado).toBe(120)
    expect(r.base.orcamentos.every((o) => o.situacao === 'aprovado' && o.decididoPorId === admin)).toBe(true)
  })

  it('aprovar vários é tudo ou nada', () => {
    const { base, eng, admin } = cenario()
    const um = enviado(base, eng, 'e1')
    const dois = salvo(um, eng, 'e2', [item(cimento, 5)]) // ainda em elaboração
    const r = aprovarOrcamentos(dois, admin, dois.orcamentos.map((o) => o.id), relogio)
    expect(r.ok).toBe(false)
    expect(dois.orcamentos.find((o) => o.etapaId === 'e1')!.situacao).toBe('aguardando')
  })

  it('devolver exige motivo, o engenheiro corrige e envia de novo', () => {
    const { base, eng, admin } = cenario()
    const e = enviado(base, eng, 'e1')
    const id = e.orcamentos[0]!.id
    expect(devolverOrcamento(e, admin, id, ' ', relogio).ok).toBe(false)
    const d = devolverOrcamento(e, admin, id, 'Falta a empreitada.', relogio)
    if (!d.ok) throw new Error(d.erro)
    expect(situacaoDaEtapa(d.base, 'e1')).toBe('devolvido')
    expect(d.base.orcamentos[0]!.motivoDevolucao).toBe('Falta a empreitada.')
    const corrigido = salvo(d.base, eng, 'e1', [item(cimento, 10)], 2000)
    expect(situacaoDaEtapa(corrigido, 'e1')).toBe('em_elaboracao')
    const de_novo = enviarParaAprovacao(corrigido, eng, id, relogio)
    if (!de_novo.ok) throw new Error(de_novo.erro)
    expect(de_novo.base.orcamentos[0]!.motivoDevolucao).toBeNull()
  })

  it('aprovar uma etapa que o engenheiro acabou de retirar falha com aviso claro', () => {
    const { base, eng, admin } = cenario()
    const e = enviado(base, eng, 'e1')
    const r = retirarEnvio(e, eng, e.orcamentos[0]!.id, relogio)
    if (!r.ok) throw new Error(r.erro)
    const t = aprovarOrcamentos(r.base, admin, [e.orcamentos[0]!.id], relogio)
    expect(t.ok).toBe(false)
    if (!t.ok) expect(t.erro).toContain('retirado')
  })
})

describe('revisão depois de aprovado', () => {
  it('aprovada trava; só se muda abrindo revisão, e a original continua valendo até a nova ser aprovada', () => {
    const { base, eng, admin } = cenario()
    const ap = aprovado(base, eng, admin, 'e1', [item(cimento, 100)])
    expect(salvarOrcamento(ap, eng, 'e1', { itens: [], empreitada: 0 }, relogio).ok).toBe(false)
    expect(descartarOrcamento(ap, eng, ap.orcamentos[0]!.id).ok).toBe(false)
    const rev = abrirRevisao(ap, eng, 'e1', relogio)
    if (!rev.ok) throw new Error(rev.erro)
    expect(rev.base.orcamentos).toHaveLength(2)
    const aberta = orcamentoAberto(rev.base, 'e1')!
    expect(aberta.revisao).toBe(2)
    expect(aberta.baseadoNaRevisao).toBe(1)
    expect(aberta.itens).toHaveLength(1)
    expect(situacaoDaEtapa(rev.base, 'e1')).toBe('em_elaboracao')
    expect(resumoDaObra(rev.base, 'obra-1').etapas[0]!.emRevisao).toBe(true)
    expect(resumoDaObra(rev.base, 'obra-1').totalAprovado).toBe(80)
    expect(abrirRevisao(rev.base, eng, 'e1', relogio).ok).toBe(false)
  })

  it('aprovada a revisão 2, a 1 vira substituída e fica guardada', () => {
    const { base, eng, admin } = cenario()
    const ap = aprovado(base, eng, admin, 'e1', [item(cimento, 100)])
    const rev = abrirRevisao(ap, eng, 'e1', relogio)
    if (!rev.ok) throw new Error(rev.erro)
    const editado = salvo(rev.base, eng, 'e1', [item(cimento, 200)])
    const env = enviarParaAprovacao(editado, eng, orcamentoAberto(editado, 'e1')!.id, relogio)
    if (!env.ok) throw new Error(env.erro)
    const novo = aprovarOrcamentos(env.base, admin, [orcamentoAberto(env.base, 'e1')!.id], relogio)
    if (!novo.ok) throw new Error(novo.erro)
    expect(novo.base.orcamentos.map((o) => [o.revisao, o.situacao])).toEqual([[1, 'substituido'], [2, 'aprovado']])
    expect(totalDoItem(orcamentoVigente(novo.base, 'e1')!.itens[0]!)).toBe(160)
    expect(novo.base.orcamentos[0]!.itens[0]!.quantidade).toBe(100)
  })

  it('revisão devolvida ou descartada não derruba o orçamento aprovado', () => {
    const { base, eng, admin } = cenario()
    const ap = aprovado(base, eng, admin, 'e1', [item(cimento, 100)])
    const rev = abrirRevisao(ap, eng, 'e1', relogio)
    if (!rev.ok) throw new Error(rev.erro)
    const descartada = descartarOrcamento(rev.base, eng, orcamentoAberto(rev.base, 'e1')!.id)
    if (!descartada.ok) throw new Error(descartada.erro)
    expect(situacaoDaEtapa(descartada.base, 'e1')).toBe('aprovado')
    expect(orcamentoVigente(descartada.base, 'e1')).not.toBeNull()
  })

  it('só abre revisão de orçamento aprovado', () => {
    const { base, eng } = cenario()
    expect(abrirRevisao(base, eng, 'e1', relogio).ok).toBe(false)
    const a = salvo(base, eng, 'e1', [item(cimento, 1)])
    expect(abrirRevisao(a, eng, 'e1', relogio).ok).toBe(false)
  })
})

describe('resumo da obra e etapas', () => {
  it('conta "2 de 4 etapas orçadas" só com as aprovadas', () => {
    const { base, eng, admin } = cenario()
    const a = aprovado(base, eng, admin, 'e1', [item(cimento, 10)])
    const b = salvo(a, eng, 'e2', [item(cimento, 10)])
    const r = resumoDaObra(b, 'obra-1')
    expect(r.etapasOrcadas).toBe(1)
    expect(r.etapasTotal).toBe(2)
    expect(r.totalAprovado).toBe(8)
    expect(r.totalEmAndamento).toBe(8)
    expect(r.etapas.map((e) => e.situacao)).toEqual(['aprovado', 'em_elaboracao'])
  })

  it('a etapa com orçamento não pode ser excluída, e sem orçamento pode', () => {
    const { base, eng, admin } = cenario()
    const a = salvo(base, eng, 'e1', [item(cimento, 10)])
    expect(removerEtapa(a, admin, 'e1').ok).toBe(false)
    expect(removerEtapa(a, admin, 'e2').ok).toBe(true)
  })
})
