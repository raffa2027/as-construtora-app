import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { formatarMoeda } from '@/domain/datas'
import { estruturaVazia } from '@/domain/estrutura'
import {
  abrirRevisao, aguardandoAprovacao, aprovarOrcamentos, avisosDoOrcamento, criarComplemento, descartarOrcamento, etapaCompleta, devolverOrcamento, enviarParaAprovacao,
  itemDaSinapi, itemProprio, orcamentoAberto, orcamentoVigente, precoDoItem, problemasParaEnviar, resumoDaObra, retirarEnvio,
  complementoEmAndamento, orcamentosDevolvidos, orcamentosParaAprovar, salvarOrcamento, situacaoDaEtapa, totaisDoOrcamento, totalDoItem, trocarModoDoItem, type DadosDeItemSinapi,
} from '@/domain/orcamento'
import { alertasDoUsuario } from '@/domain/alertas'
import { avisosDeOrcamento, avisosNovos } from '@/domain/avisosOrcamento'
import { removerEtapa } from '@/domain/etapas'
import { escaparHtml, htmlDaEtapa, htmlDaObra, textoDaEtapa, textoDaObra } from '@/domain/relatorioOrcamento'
import type { BaseDados, EmpreitadaOrcamento, Etapa, ItemOrcamento, Relogio } from '@/domain/tipos'

let contador = 0
const relogio: Relogio = { novoId: () => `id-${++contador}`, agora: () => `2026-12-0${Math.min(9, 1 + Math.floor(contador / 50))}T10:00:00Z` }

const alvenaria: DadosDeItemSinapi = { tipo: 'composicao', codigo: '103330', descricao: 'ALVENARIA DE VEDAÇÃO', unidade: 'M2', preco: 111.51, material: 56.44, maoDeObra: 54.15, equipamento: 0.5, outros: 0 }
const cimento: DadosDeItemSinapi = { tipo: 'insumo', codigo: '1379', descricao: 'CIMENTO PORTLAND', unidade: 'KG', preco: 0.8, material: 0.8, maoDeObra: 0, equipamento: 0, outros: 0 }
const emp = (valor: number, atividade = 'Alvenaria', empreiteiroId: string | null = null): EmpreitadaOrcamento => ({ id: `em-${++contador}`, atividade, valor, empreiteiroId })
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

function salvo(base: BaseDados, autor: string, etapaId: string, itens: ItemOrcamento[], empreitadas: EmpreitadaOrcamento[] = [], numero = 1): BaseDados {
  const r = salvarOrcamento(base, autor, etapaId, numero, { itens, empreitadas }, relogio)
  if (!r.ok) throw new Error(r.erro)
  return r.base
}
function aprovado(base: BaseDados, eng: string, admin: string, etapaId: string, itens: ItemOrcamento[], empreitadas: EmpreitadaOrcamento[] = [], numero = 1): BaseDados {
  const a = salvo(base, eng, etapaId, itens, empreitadas, numero)
  const e = enviarParaAprovacao(a, eng, orcamentoAberto(a, etapaId, numero)!.id, relogio)
  if (!e.ok) throw new Error(e.erro)
  const p = aprovarOrcamentos(e.base, admin, [orcamentoAberto(e.base, etapaId, numero)!.id], relogio)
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
    const t = totaisDoOrcamento({ itens, empreitadas: [emp(2000, 'Alvenaria'), emp(1000, 'Reboco')] })
    expect(t.materialSinapi).toBe(644.4)
    expect(t.maoDeObraSinapi).toBe(741.5)
    expect(t.proprios).toBe(900)
    expect(t.empreitada).toBe(3000)
    expect(t.outrosSinapi).toBe(9.2) // 1115,10 - 564,40 - 541,50
    expect(t.total).toBe(5295.1)
    expect(Math.round((t.materialSinapi + t.maoDeObraSinapi + t.outrosSinapi + t.empreitada + t.proprios) * 100) / 100).toBe(t.total)
  })

  it('avisa quando há mão de obra da SINAPI e empreitada ao mesmo tempo', () => {
    expect(avisosDoOrcamento({ itens: [item(alvenaria, 1, 'com_mao_de_obra')], empreitadas: [emp(100)] })).toHaveLength(1)
    expect(avisosDoOrcamento({ itens: [item(alvenaria, 1)], empreitadas: [emp(100)] })).toHaveLength(0)
    expect(avisosDoOrcamento({ itens: [item(alvenaria, 1, 'com_mao_de_obra')], empreitadas: [] })).toHaveLength(0)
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
    expect(salvarOrcamento(base, outro, 'e1', 1, { itens: [], empreitadas: [] }, relogio).ok).toBe(false)
    expect(salvarOrcamento(base, outro, 'e3', 1, { itens: [], empreitadas: [] }, relogio).ok).toBe(true)
  })

  it('barra dados sem sentido ao salvar', () => {
    const { base, eng } = cenario()
    const tenta = (itens: ItemOrcamento[], empreitadas: EmpreitadaOrcamento[] = []) => salvarOrcamento(base, eng, 'e1', 1, { itens, empreitadas }, relogio)
    expect(tenta([item(cimento, -1)]).ok).toBe(false)
    expect(tenta([], [emp(-5)]).ok).toBe(false)
    expect(tenta([], [emp(100, '  ')]).ok).toBe(false)
    expect(tenta([], [emp(100, 'Reboco', 'nao-existe')]).ok).toBe(false)
    const repetido = item(cimento, 1)
    expect(tenta([repetido, repetido]).ok).toBe(false)
    expect(tenta([{ ...item(cimento, 1), descricao: '  ' }]).ok).toBe(false)
    expect(tenta([itemProprio({ id: 'p', descricao: 'X', unidade: 'UN', quantidade: 1, preco: -1, tipoCusto: 'material' })]).ok).toBe(false)
  })

  it('o item próprio só aceita unidade da lista', () => {
    const { base, eng } = cenario()
    const com = (unidade: string) => salvarOrcamento(base, eng, 'e1', 1, { itens: [itemProprio({ id: `p-${unidade}`, descricao: 'Portão', unidade, quantidade: 1, preco: 10, tipoCusto: 'material' })], empreitadas: [] }, relogio)
    expect(com('M2').ok).toBe(true)
    expect(com('KG').ok).toBe(true)
    expect(com('metros quadrados').ok).toBe(false)
    expect(com('').ok).toBe(false)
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
    expect(salvarOrcamento(e.base, eng, 'e1', 1, { itens: [], empreitadas: [] }, relogio).ok).toBe(false)
    const r = retirarEnvio(e.base, eng, e.base.orcamentos[0]!.id, relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(situacaoDaEtapa(r.base, 'e1')).toBe('em_elaboracao')
    expect(aguardandoAprovacao(r.base)).toHaveLength(0)
    expect(salvarOrcamento(r.base, eng, 'e1', 1, { itens: [item(cimento, 3)], empreitadas: [] }, relogio).ok).toBe(true)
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
    const e = enviarParaAprovacao(a, eng, orcamentoAberto(a, etapaId, 1)!.id, relogio)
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
    const corrigido = salvo(d.base, eng, 'e1', [item(cimento, 10)], [emp(2000)])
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
    expect(salvarOrcamento(ap, eng, 'e1', 1, { itens: [], empreitadas: [] }, relogio).ok).toBe(false)
    expect(descartarOrcamento(ap, eng, ap.orcamentos[0]!.id).ok).toBe(false)
    const rev = abrirRevisao(ap, eng, 'e1', 1, relogio)
    if (!rev.ok) throw new Error(rev.erro)
    expect(rev.base.orcamentos).toHaveLength(2)
    const aberta = orcamentoAberto(rev.base, 'e1', 1)!
    expect(aberta.revisao).toBe(2)
    expect(aberta.baseadoNaRevisao).toBe(1)
    expect(aberta.itens).toHaveLength(1)
    expect(situacaoDaEtapa(rev.base, 'e1')).toBe('em_elaboracao')
    expect(resumoDaObra(rev.base, 'obra-1').etapas[0]!.totalEmAndamento).toBe(80)
    expect(resumoDaObra(rev.base, 'obra-1').totalAprovado).toBe(80)
    expect(abrirRevisao(rev.base, eng, 'e1', 1, relogio).ok).toBe(false)
  })

  it('aprovada a revisão 2, a 1 vira substituída e fica guardada', () => {
    const { base, eng, admin } = cenario()
    const ap = aprovado(base, eng, admin, 'e1', [item(cimento, 100)])
    const rev = abrirRevisao(ap, eng, 'e1', 1, relogio)
    if (!rev.ok) throw new Error(rev.erro)
    const editado = salvo(rev.base, eng, 'e1', [item(cimento, 200)])
    const env = enviarParaAprovacao(editado, eng, orcamentoAberto(editado, 'e1', 1)!.id, relogio)
    if (!env.ok) throw new Error(env.erro)
    const novo = aprovarOrcamentos(env.base, admin, [orcamentoAberto(env.base, 'e1', 1)!.id], relogio)
    if (!novo.ok) throw new Error(novo.erro)
    expect(novo.base.orcamentos.map((o) => [o.revisao, o.situacao])).toEqual([[1, 'substituido'], [2, 'aprovado']])
    expect(totalDoItem(orcamentoVigente(novo.base, 'e1', 1)!.itens[0]!)).toBe(160)
    expect(novo.base.orcamentos[0]!.itens[0]!.quantidade).toBe(100)
  })

  it('revisão devolvida ou descartada não derruba o orçamento aprovado', () => {
    const { base, eng, admin } = cenario()
    const ap = aprovado(base, eng, admin, 'e1', [item(cimento, 100)])
    const rev = abrirRevisao(ap, eng, 'e1', 1, relogio)
    if (!rev.ok) throw new Error(rev.erro)
    const descartada = descartarOrcamento(rev.base, eng, orcamentoAberto(rev.base, 'e1', 1)!.id)
    if (!descartada.ok) throw new Error(descartada.erro)
    expect(situacaoDaEtapa(descartada.base, 'e1')).toBe('aprovado')
    expect(orcamentoVigente(descartada.base, 'e1', 1)).not.toBeNull()
  })

  it('só abre revisão de orçamento aprovado', () => {
    const { base, eng } = cenario()
    expect(abrirRevisao(base, eng, 'e1', 1, relogio).ok).toBe(false)
    const a = salvo(base, eng, 'e1', [item(cimento, 1)])
    expect(abrirRevisao(a, eng, 'e1', 1, relogio).ok).toBe(false)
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

describe('empreitadas', () => {
  it('uma etapa pode ter várias empreitadas, de empreiteiros diferentes, e o total soma todas', () => {
    const { base, eng } = cenario()
    const a = salvo(base, eng, 'e1', [], [emp(1500, 'Alvenaria do térreo'), emp(2500, 'Reboco externo')])
    const o = a.orcamentos[0]!
    expect(o.empreitadas).toHaveLength(2)
    expect(totaisDoOrcamento(o).empreitada).toBe(4000)
    expect(totaisDoOrcamento(o).total).toBe(4000)
  })

  it('dá para enviar só com empreitada, mas não com empreitada sem valor', () => {
    const { base, eng } = cenario()
    const com = salvo(base, eng, 'e1', [], [emp(1500)])
    expect(enviarParaAprovacao(com, eng, com.orcamentos[0]!.id, relogio).ok).toBe(true)
    const zerada = salvo(base, eng, 'e1', [item(cimento, 1)], [emp(0)])
    expect(enviarParaAprovacao(zerada, eng, zerada.orcamentos[0]!.id, relogio).ok).toBe(false)
  })
})

describe('orçamento complementar', () => {
  it('só complementa etapa que já tem algo aprovado', () => {
    const { base, eng } = cenario()
    expect(criarComplemento(base, eng, 'e1', relogio).ok).toBe(false)
    const rascunho = salvo(base, eng, 'e1', [item(cimento, 1)])
    expect(criarComplemento(rascunho, eng, 'e1', relogio).ok).toBe(false)
  })

  it('o complemento nasce vazio, é aprovado à parte e o original continua intacto', () => {
    const { base, eng, admin } = cenario()
    const ap = aprovado(base, eng, admin, 'e1', [item(cimento, 100)]) // 80
    const c = criarComplemento(ap, eng, 'e1', relogio)
    if (!c.ok) throw new Error(c.erro)
    const novo = c.base.orcamentos.find((o) => o.numero === 2)!
    expect(novo.itens).toHaveLength(0)
    expect(novo.situacao).toBe('em_elaboracao')
    expect(situacaoDaEtapa(c.base, 'e1')).toBe('em_elaboracao')
    // O original segue aprovado enquanto o complemento está em elaboração.
    expect(orcamentoVigente(c.base, 'e1', 1)!.situacao).toBe('aprovado')
    expect(resumoDaObra(c.base, 'obra-1').totalAprovado).toBe(80)
    const pronto = aprovado(c.base, eng, admin, 'e1', [item(pedreiro, 4)], [], 2) // 100
    const resumo = resumoDaObra(pronto, 'obra-1')
    expect(resumo.totalAprovado).toBe(180)
    expect(resumo.etapasOrcadas).toBe(1)
    expect(pronto.orcamentos.find((o) => o.numero === 1)!.itens).toHaveLength(1)
    expect(pronto.orcamentos.find((o) => o.numero === 1)!.situacao).toBe('aprovado')
    expect(situacaoDaEtapa(pronto, 'e1')).toBe('aprovado')
  })

  it('o administrador aprova só o complemento, sem mexer no original', () => {
    const { base, eng, admin } = cenario()
    const ap = aprovado(base, eng, admin, 'e1', [item(cimento, 100)])
    const c = criarComplemento(ap, eng, 'e1', relogio)
    if (!c.ok) throw new Error(c.erro)
    const comItens = salvo(c.base, eng, 'e1', [item(pedreiro, 2)], [], 2)
    const env = enviarParaAprovacao(comItens, eng, orcamentoAberto(comItens, 'e1', 2)!.id, relogio)
    if (!env.ok) throw new Error(env.erro)
    expect(aguardandoAprovacao(env.base).map((o) => o.numero)).toEqual([2])
    expect(situacaoDaEtapa(env.base, 'e1')).toBe('aguardando')
    const dev = devolverOrcamento(env.base, admin, orcamentoAberto(env.base, 'e1', 2)!.id, 'Falta o servente.', relogio)
    if (!dev.ok) throw new Error(dev.erro)
    expect(orcamentoVigente(dev.base, 'e1', 1)!.situacao).toBe('aprovado')
  })

  it('pode haver mais de um complemento, numerados em sequência, um de cada vez', () => {
    const { base, eng, admin } = cenario()
    const ap = aprovado(base, eng, admin, 'e1', [item(cimento, 100)])
    const c1 = criarComplemento(ap, eng, 'e1', relogio)
    if (!c1.ok) throw new Error(c1.erro)
    const aprovado2 = aprovado(c1.base, eng, admin, 'e1', [item(cimento, 5)], [], 2)
    const c2 = criarComplemento(aprovado2, eng, 'e1', relogio)
    if (!c2.ok) throw new Error(c2.erro)
    expect(c2.base.orcamentos.map((o) => o.numero)).toEqual([1, 2, 3])
  })

  it('corrigir um aprovado é pela revisão, só daquele orçamento', () => {
    const { base, eng, admin } = cenario()
    const ap = aprovado(base, eng, admin, 'e1', [item(cimento, 100)])
    const c = criarComplemento(ap, eng, 'e1', relogio)
    if (!c.ok) throw new Error(c.erro)
    const dois = aprovado(c.base, eng, admin, 'e1', [item(pedreiro, 4)], [], 2)
    const rev = abrirRevisao(dois, eng, 'e1', 2, relogio)
    if (!rev.ok) throw new Error(rev.erro)
    expect(rev.base.orcamentos.filter((o) => o.numero === 1)).toHaveLength(1)
    expect(rev.base.orcamentos.filter((o) => o.numero === 2).map((o) => o.revisao)).toEqual([1, 2])
    expect(orcamentoAberto(rev.base, 'e1', 1)).toBeNull()
  })
})

describe('etapa completa', () => {
  it('junta os itens e os totais do original e dos complementos aprovados', () => {
    const { base, eng, admin } = cenario()
    const um = aprovado(base, eng, admin, 'e1', [item(cimento, 100)], [emp(1000, 'Alvenaria')])
    const c = criarComplemento(um, eng, 'e1', relogio)
    if (!c.ok) throw new Error(c.erro)
    const dois = aprovado(c.base, eng, admin, 'e1', [item(pedreiro, 4)], [emp(500, 'Reboco')], 2)
    const completa = etapaCompleta(dois, 'e1')!
    expect(completa.orcamentos.map((o) => o.numero)).toEqual([1, 2])
    expect(completa.itens.map((i) => i.numero)).toEqual([1, 2])
    expect(completa.empreitadas.map((e) => e.empreitada.atividade)).toEqual(['Alvenaria', 'Reboco'])
    expect(completa.totais.total).toBe(1680)
    expect(completa.totais.empreitada).toBe(1500)
    expect(completa.incluiNaoAprovado).toBe(false)
  })

  it('o PDF e a visão padrão só trazem o aprovado; o engenheiro pode ver também o que está em elaboração', () => {
    const { base, eng, admin } = cenario()
    const um = aprovado(base, eng, admin, 'e1', [item(cimento, 100)])
    const c = criarComplemento(um, eng, 'e1', relogio)
    if (!c.ok) throw new Error(c.erro)
    const rascunho = salvo(c.base, eng, 'e1', [item(pedreiro, 4)], [], 2)
    expect(etapaCompleta(rascunho, 'e1')!.totais.total).toBe(80)
    const com = etapaCompleta(rascunho, 'e1', { incluirEmAndamento: true })!
    expect(com.totais.total).toBe(180)
    expect(com.incluiNaoAprovado).toBe(true)
  })

  it('etapa sem nada aprovado vem vazia, e etapa inexistente vem nula', () => {
    const { base, eng } = cenario()
    expect(etapaCompleta(salvo(base, eng, 'e1', [item(cimento, 1)]), 'e1')!.itens).toHaveLength(0)
    expect(etapaCompleta(base, 'nao-existe')).toBeNull()
  })
})

describe('fila de aprovação e avisos', () => {
  function enviadoPeloEngenheiro() {
    const { base, eng, admin, outro } = cenario()
    const a = salvo(base, eng, 'e1', [item(cimento, 100)])
    const e = enviarParaAprovacao(a, eng, orcamentoAberto(a, 'e1', 1)!.id, relogio)
    if (!e.ok) throw new Error(e.erro)
    return { base: e.base, eng, admin, outro }
  }
  const pessoa = (base: BaseDados, id: string) => ({ usuario: base.usuarios.find((u) => u.id === id)!, perfil: base.perfis.find((p) => p.id === base.usuarios.find((u) => u.id === id)!.perfilId)! })

  it('só quem aprova vê o orçamento na fila', () => {
    const { base, eng, admin } = enviadoPeloEngenheiro()
    expect(orcamentosParaAprovar(base, admin)).toHaveLength(1)
    expect(orcamentosParaAprovar(base, eng)).toHaveLength(0)
  })

  it('o administrador recebe o alerta de orçamento aguardando, e o engenheiro não', () => {
    const { base, eng, admin } = enviadoPeloEngenheiro()
    const doAdmin = pessoa(base, admin)
    const doEng = pessoa(base, eng)
    const ids = (alertas: { id: string }[]) => alertas.map((a) => a.id).filter((id) => id.startsWith('orcamento-'))
    expect(ids(alertasDoUsuario(base, doAdmin.usuario, doAdmin.perfil, '2026-12-08'))).toHaveLength(1)
    expect(ids(alertasDoUsuario(base, doEng.usuario, doEng.perfil, '2026-12-08'))).toHaveLength(0)
  })

  it('devolvido vira alerta para o engenheiro da obra, e não para o de outra obra', () => {
    const { base, eng, admin, outro } = enviadoPeloEngenheiro()
    const d = devolverOrcamento(base, admin, base.orcamentos[0]!.id, 'Falta a empreitada.', relogio)
    if (!d.ok) throw new Error(d.erro)
    expect(orcamentosDevolvidos(d.base, eng)).toHaveLength(1)
    expect(orcamentosDevolvidos(d.base, outro)).toHaveLength(0)
    const doEng = pessoa(d.base, eng)
    const alerta = alertasDoUsuario(d.base, doEng.usuario, doEng.perfil, '2026-12-08').find((a) => a.id.startsWith('orcamento-devolvido'))
    expect(alerta?.detalhe).toContain('Falta a empreitada.')
    expect(alerta?.rota).toBe('/andamento/obra-1/orcamento/e1/1')
    expect(orcamentosParaAprovar(d.base, admin)).toHaveLength(0)
  })

  it('o alerta some quando o orçamento é aprovado ou o envio é retirado', () => {
    const { base, eng, admin } = enviadoPeloEngenheiro()
    const ap = aprovarOrcamentos(base, admin, [base.orcamentos[0]!.id], relogio)
    if (!ap.ok) throw new Error(ap.erro)
    expect(orcamentosParaAprovar(ap.base, admin)).toHaveLength(0)
    const re = retirarEnvio(base, eng, base.orcamentos[0]!.id, relogio)
    if (!re.ok) throw new Error(re.erro)
    expect(orcamentosParaAprovar(re.base, admin)).toHaveLength(0)
  })

  it('só notifica o que é novo, e nada na primeira vez', () => {
    const { base, admin } = enviadoPeloEngenheiro()
    const atuais = avisosDeOrcamento(base, admin)
    expect(atuais).toHaveLength(1)
    expect(avisosNovos(atuais, null)).toEqual([])
    expect(avisosNovos(atuais, [])).toHaveLength(1)
    expect(avisosNovos(atuais, atuais.map((a) => a.chave))).toEqual([])
  })

  it('um novo envio do mesmo orçamento volta a avisar', () => {
    const { base, eng, admin } = enviadoPeloEngenheiro()
    const primeira = avisosDeOrcamento(base, admin)
    const re = retirarEnvio(base, eng, base.orcamentos[0]!.id, relogio)
    if (!re.ok) throw new Error(re.erro)
    const de_novo = enviarParaAprovacao(re.base, eng, re.base.orcamentos[0]!.id, { novoId: relogio.novoId, agora: () => '2026-12-09T11:00:00Z' })
    if (!de_novo.ok) throw new Error(de_novo.erro)
    const segunda = avisosDeOrcamento(de_novo.base, admin)
    expect(avisosNovos(segunda, primeira.map((a) => a.chave))).toHaveLength(1)
  })
})

describe('relatório em PDF', () => {
  function aprovado() {
    const { base, eng, admin } = cenario()
    const a = salvo(base, eng, 'e1', [item({ ...cimento, descricao: 'CIMENTO <A&B>' }, 100)], [{ id: 'emp1', atividade: 'Alvenaria', valor: 5000, empreiteiroId: null }])
    const e = enviarParaAprovacao(a, eng, orcamentoAberto(a, 'e1', 1)!.id, relogio)
    if (!e.ok) throw new Error(e.erro)
    const ap = aprovarOrcamentos(e.base, admin, [orcamentoAberto(e.base, 'e1', 1)!.id], relogio)
    if (!ap.ok) throw new Error(ap.erro)
    return { base: ap.base, obra: ap.base.obras.find((o) => o.id === 'obra-1')! }
  }

  it('escapa o texto para não quebrar o documento', () => {
    expect(escaparHtml('<b>"A" & \'B\'</b>')).toBe('&lt;b&gt;&quot;A&quot; &amp; &#39;B&#39;&lt;/b&gt;')
  })

  it('o PDF da etapa traz os itens, a empreitada e o total', () => {
    const { base, obra } = aprovado()
    const html = htmlDaEtapa(base, obra, 'e1', false, '2026-12-08')
    expect(html).toContain('CIMENTO &lt;A&amp;B&gt;')
    expect(html).toContain('Empreitada: Alvenaria')
    expect(html).toContain(formatarMoeda(5080))
    expect(html).not.toContain('não foi aprovado')
  })

  it('o PDF da obra traz o resumo e só as etapas orçadas', () => {
    const { base, obra } = aprovado()
    const html = htmlDaObra(base, obra, '2026-12-08')
    expect(html).toContain('Total da obra')
    expect(html).toContain('1 de ')
    expect(html).toContain(formatarMoeda(5080))
  })

  it('etapa sem orçamento avisa que não há orçamento', () => {
    const { base, obra } = aprovado()
    expect(htmlDaEtapa(base, obra, 'e2', false, '2026-12-08')).toContain('ainda não tem orçamento')
  })

  it('o texto para WhatsApp traz itens, empreitada e total, sem HTML', () => {
    const { base, obra } = aprovado()
    const etapa = textoDaEtapa(base, obra, 'e1', false, '2026-12-08')
    expect(etapa).toContain('CIMENTO <A&B>')
    expect(etapa).toContain('Empreitada: Alvenaria')
    expect(etapa).toContain(`Total da etapa: ${formatarMoeda(5080)}`)
    expect(textoDaObra(base, obra, '2026-12-08')).toContain(`TOTAL DA OBRA: ${formatarMoeda(5080)}`)
    expect(textoDaEtapa(base, obra, 'e2', false, '2026-12-08')).toContain('ainda não tem orçamento')
  })

describe('item próprio de mão de obra', () => {
  it('não exige unidade, mas os outros tipos exigem', () => {
    const maoDeObra = itemProprio({ id: 'm1', descricao: 'Pedreiro', unidade: '', quantidade: 2, preco: 150, tipoCusto: 'mao_de_obra' })
    const material = itemProprio({ id: 'm2', descricao: 'Areia', unidade: '', quantidade: 2, preco: 150, tipoCusto: 'material' })
    const { base, eng } = cenario()
    expect(salvarOrcamento(base, eng, 'e1', 1, { itens: [maoDeObra], empreitadas: [] }, relogio).ok).toBe(true)
    expect(salvarOrcamento(base, eng, 'e1', 1, { itens: [material], empreitadas: [] }, relogio).ok).toBe(false)
  })
})

describe('um complemento por vez', () => {
  it('não cria outro complemento enquanto o anterior não foi aprovado', () => {
    const { base, eng, admin } = cenario()
    const a = salvo(base, eng, 'e1', [item(cimento, 10)])
    const e = enviarParaAprovacao(a, eng, orcamentoAberto(a, 'e1', 1)!.id, relogio)
    if (!e.ok) throw new Error(e.erro)
    const ap = aprovarOrcamentos(e.base, admin, [orcamentoAberto(e.base, 'e1', 1)!.id], relogio)
    if (!ap.ok) throw new Error(ap.erro)
    const c2 = criarComplemento(ap.base, eng, 'e1', relogio)
    if (!c2.ok) throw new Error(c2.erro)
    const c3 = criarComplemento(c2.base, eng, 'e1', relogio)
    expect(c3.ok).toBe(false)
    expect(complementoEmAndamento(c2.base, 'e1')?.numero).toBe(2)
  })
})
})
