import { describe, expect, it } from 'vitest'
import { CONDICOES_INICIAIS, pagamentoDaCondicao } from '@/domain/condicoesPagamento'
import { criarBaseInicial } from '@/dados/seed'
import { documentosDeCompra, filtrarDocumentosDeCompra } from '@/domain/documentosCompra'
import { podeMovimentarEstoque, podeVerEstoque, registrarSaida } from '@/domain/estoque'
import { estruturaVazia } from '@/domain/estrutura'
import { aprovarPedidos, enviarPedido, podeAprovarPedido, podeConsultarCompras, podeEditarPedido, podeVerPedido, salvarMaterial, salvarPedido, abrirRevisaoPedido, type EntradaPedido } from '@/domain/pedidos'
import { alertasDoUsuario } from '@/domain/alertas'
import { podeVerContratos } from '@/domain/empreitadas'
import { podeVerDespesas } from '@/domain/despesas'
import { anexarAoRecebimento, cancelarPedidoDeCorrecao, conferirCorrecoes, entregasComCorrecaoParaConferir, entregaTravada, conferirDiferencaDaNota, correcoesPedidasAoEngenheiro, pedirCorrecaoDaEntrega, responderQueNaoHaErro, corrigirRecebimento, corrigirValorDaNota, entregasParaConferirOValorDigitado, podeCorrigirValorDaNota, diferencaDaNota, entregasComDiferenca, encerrarPedido, podeCorrigirRecebimento, entregasSemAnexo, excluirRecebimento, registrarRecebimento, removerAnexoRecebimento, valorPeloPedidoDaEntrega, rotuloDoRecebimento, situacaoDoRecebimento, type EntradaRecebimento } from '@/domain/recebimentos'
import type { ArquivoRevisao, BaseDados, ItemPedido, Pessoa, Relogio } from '@/domain/tipos'

let contador = 0
const relogio: Relogio = { novoId: () => `id-${++contador}`, agora: () => '2026-12-10T12:00:00.000Z' }

function cenario() {
  const inicial = criarBaseInicial()
  const obra = {
    id: 'obra-1', nome: 'obra-1', endereco: '', cidade: '', uf: '', status: 'EM EXECUÇÃO' as const, inicio: null, previsaoTermino: null, dataRealTermino: null,
    dataFinalizacaoEmpreendimento: null, dataInicioVendas: null, areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '',
    dataPesosDefinidos: null, campos: [], estrutura: estruturaVazia(),
  }
  const modelo = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const eng = { ...modelo, id: 'eng', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
  const fornecedor: Pessoa = {
    id: 'forn', papeis: ['MATERIAL'], tipoPessoa: 'EMPRESA', nome: '', cpf: '', razaoSocial: 'Casa do Construtor', nomeFantasia: '', cnpj: '', inscricao: '',
    contato: '', pix: '', banco: '', agencia: '', conta: '', servicosOuMateriais: '', emiteNf: true, usuarioId: null,
  }
  const etapa = { id: 'fund', obraId: 'obra-1', nome: 'Fundação', bloco: '', ordem: 1, peso: 50, inicio: null, previsaoTermino: null, dataConclusao: null, responsavelId: null }
  const base: BaseDados = { ...inicial, usuarios: [...inicial.usuarios, eng], obras: [obra], etapas: [etapa], pessoas: [fornecedor] }
  return { base, eng: 'eng', admin: modelo.id }
}

const item = (id: string, materialId: string, quantidade: number, preco: number, nome = 'Cimento'): ItemPedido => ({ id, materialId, nome, unidade: 'SC', quantidade, precoUnitario: preco, destino: { tipo: 'estoque' } })

const avista = (itens: ItemPedido[], desconto = 0) => pagamentoDaCondicao(CONDICOES_INICIAIS[0]!, Math.max(0, itens.reduce((soma, item) => soma + item.quantidade * item.precoUnitario, 0) - desconto), '2026-12-01', () => 'par-1')

function pedidoAprovado(desconto = 0) {
  const { base, eng, admin } = cenario()
  const m = salvarMaterial(base, eng, { nome: 'Cimento', unidade: 'SC', codigoSinapi: '' }, relogio)
  if (!m.ok) throw new Error(m.erro)
  const entrada: EntradaPedido = { fornecedorId: 'forn', itens: [item('a', m.id!, 50, 32), item('b', m.id!, 10, 10, 'Areia')], desconto, observacao: '', pagamento: avista([item('a', m.id!, 50, 32), item('b', m.id!, 10, 10, 'Areia')], desconto) }
  const s = salvarPedido(m.base, eng, 'obra-1', null, entrada, relogio)
  if (!s.ok) throw new Error(s.erro)
  const e = enviarPedido(s.base, eng, s.id!, relogio)
  if (!e.ok) throw new Error(e.erro)
  const ap = aprovarPedidos(e.base, admin, [s.id!], relogio)
  if (!ap.ok) throw new Error(ap.erro)
  return { base: ap.base, eng, admin, pedidoId: s.id! }
}

const nota = (itens: EntradaRecebimento['itens'], numero = '123'): EntradaRecebimento => ({ documento: 'nota_fiscal', numeroDocumento: numero, data: '2026-12-10', itens, observacao: '' })

function receber(base: BaseDados, autor: string, entrada: EntradaRecebimento) {
  const r = registrarRecebimento(base, autor, 'obra-1', 1, entrada, relogio)
  if (!r.ok) throw new Error(r.erro)
  return r.base
}

describe('recebimento de pedido aprovado', () => {
  it('recebe em partes: aberto, parcial e fechado ("recebido 30 de 50")', () => {
    const { base, eng } = pedidoAprovado()
    const vigente = () => base.pedidos[0]!
    expect(situacaoDoRecebimento(base, vigente()).estado).toBe('aberto')
    const um = receber(base, eng, nota([{ itemId: 'a', quantidade: 30 }]))
    const s1 = situacaoDoRecebimento(um, vigente())
    expect(s1.estado).toBe('parcial')
    expect(s1.itens.find((l) => l.item.id === 'a')).toMatchObject({ recebido: 30, pendente: 20 })
    const dois = receber(um, eng, { ...nota([{ itemId: 'a', quantidade: 20 }, { itemId: 'b', quantidade: 10 }], '124') })
    expect(situacaoDoRecebimento(dois, vigente()).estado).toBe('fechado')
  })

  it('não deixa receber mais do que falta, nem repetir o mesmo documento do fornecedor', () => {
    const { base, eng } = pedidoAprovado()
    expect(registrarRecebimento(base, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 51 }]), relogio).ok).toBe(false)
    const um = receber(base, eng, nota([{ itemId: 'a', quantidade: 10 }]))
    expect(registrarRecebimento(um, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 5 }]), relogio).ok).toBe(false)
    expect(registrarRecebimento(um, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 5 }], '999'), relogio).ok).toBe(true)
  })

  it('exige documento, número, data e ao menos um item', () => {
    const { base, eng } = pedidoAprovado()
    const ok = nota([{ itemId: 'a', quantidade: 1 }])
    expect(registrarRecebimento(base, eng, 'obra-1', 1, { ...ok, documento: null }, relogio).ok).toBe(false)
    expect(registrarRecebimento(base, eng, 'obra-1', 1, { ...ok, numeroDocumento: ' ' }, relogio).ok).toBe(false)
    expect(registrarRecebimento(base, eng, 'obra-1', 1, { ...ok, data: '2026-02-30' }, relogio).ok).toBe(false)
    expect(registrarRecebimento(base, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 0 }]), relogio).ok).toBe(false)
    expect(registrarRecebimento(base, eng, 'obra-1', 1, { ...ok, documento: 'pedido_venda' }, relogio).ok).toBe(true)
  })

  it('só pedido aprovado recebe', () => {
    const { base, eng } = cenario()
    expect(registrarRecebimento(base, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 1 }]), relogio).ok).toBe(false)
  })

  it('encerrar fecha o pedido com o que chegou; só o administrador desfaz', () => {
    const { base, eng, admin } = pedidoAprovado()
    const um = receber(base, eng, nota([{ itemId: 'a', quantidade: 30 }]))
    const enc = encerrarPedido(um, eng, 'obra-1', 1, relogio)
    if (!enc.ok) throw new Error(enc.erro)
    expect(situacaoDoRecebimento(enc.base, base.pedidos[0]!).estado).toBe('encerrado')
    expect(rotuloDoRecebimento(situacaoDoRecebimento(enc.base, base.pedidos[0]!))).toBe('Encerrado parcial')
    const vazio = encerrarPedido(base, eng, 'obra-1', 1, relogio)
    if (!vazio.ok) throw new Error(vazio.erro)
    expect(rotuloDoRecebimento(situacaoDoRecebimento(vazio.base, base.pedidos[0]!))).toBe('Encerrado sem entrega')
    expect(registrarRecebimento(enc.base, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 1 }], '55'), relogio).ok).toBe(false)
    const registro = enc.base.recebimentos.find((r) => r.tipo === 'encerramento')!
    expect(excluirRecebimento(enc.base, eng, registro.id).ok).toBe(false)
    const volta = excluirRecebimento(enc.base, admin, registro.id)
    expect(volta.ok && situacaoDoRecebimento(volta.base, base.pedidos[0]!).estado).toBe('parcial')
  })

  it('o valor recebido leva o desconto rateado', () => {
    const { base, eng } = pedidoAprovado(180)
    // itens: 50 x 32 = 1600 e 10 x 10 = 100; desconto 180 sobre 1700.
    const um = receber(base, eng, nota([{ itemId: 'a', quantidade: 50 }]))
    const v = situacaoDoRecebimento(um, base.pedidos[0]!).valorRecebido
    expect(v).toBeGreaterThan(1430)
    expect(v).toBeLessThan(1450)
  })

  it('a revisão não pode tirar item que já chegou nem baixar a quantidade abaixo do recebido', () => {
    const { base, eng, admin } = pedidoAprovado()
    // A revisão já estava aberta quando a primeira entrega chegou.
    const aberta0 = abrirRevisaoPedido(base, eng, 'obra-1', 1, relogio)
    if (!aberta0.ok) throw new Error(aberta0.erro)
    const um = receber(aberta0.base, eng, nota([{ itemId: 'a', quantidade: 30 }]))
    const rev = { ok: true as const, base: um, id: aberta0.id }
    const aberta = rev.base.pedidos.find((p) => p.id === rev.id)!
    const itens = (qtd: number | null) => aberta.itens.filter((i) => qtd !== null || i.id !== 'a').map((i) => (i.id === 'a' && qtd !== null ? { ...i, quantidade: qtd } : i))
    const dados = (lista: ItemPedido[]): EntradaPedido => ({ fornecedorId: 'forn', itens: lista, desconto: 0, observacao: '', pagamento: avista(lista) })
    expect(salvarPedido(rev.base, eng, 'obra-1', 1, dados(itens(20)), relogio).ok).toBe(false)
    expect(salvarPedido(rev.base, eng, 'obra-1', 1, dados(itens(null)), relogio).ok).toBe(false)
    expect(salvarPedido(rev.base, admin, 'obra-1', 1, dados(itens(40)), relogio).ok).toBe(true)
  })

  const arquivo = (nome: string): ArquivoRevisao => ({ nomeArquivo: nome, mime: 'application/pdf', tamanho: 1000, uri: `guardado:${nome}`, conteudoBase64: null })

  it('entrega sem anexo gera alerta grave para quem lança, até alguém anexar o documento', () => {
    const { base, eng, admin } = pedidoAprovado()
    const sem = receber(base, eng, nota([{ itemId: 'a', quantidade: 10 }]))
    expect(entregasSemAnexo(sem, eng)).toHaveLength(1)
    const alertasDe = (b: BaseDados, id: string) => {
      const usuario = b.usuarios.find((u) => u.id === id)!
      return alertasDoUsuario(b, usuario, b.perfis.find((x) => x.id === usuario.perfilId)!, '2026-12-10')
    }
    const alerta = alertasDe(sem, eng).find((a) => a.id.startsWith('recebimento-sem-anexo-'))
    expect(alerta?.grave).toBe(true)
    expect(alerta?.rota).toContain('/compras/')
    const id = sem.recebimentos[0]!.id
    const ok = anexarAoRecebimento(sem, eng, id, [arquivo('nota.pdf')], relogio)
    if (!ok.ok) throw new Error(ok.erro)
    expect(entregasSemAnexo(ok.base, eng)).toHaveLength(0)
    expect(alertasDe(ok.base, admin).some((a) => a.id.startsWith('recebimento-sem-anexo-'))).toBe(false)
  })

  it('já nasce com anexo quando a nota é anexada no registro', () => {
    const { base, eng } = pedidoAprovado()
    const r = registrarRecebimento(base, eng, 'obra-1', 1, { ...nota([{ itemId: 'a', quantidade: 10 }]), anexos: [arquivo('foto.jpg'), arquivo('nota.pdf')] }, relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(r.base.recebimentos[0]!.anexos).toHaveLength(2)
    expect(entregasSemAnexo(r.base, eng)).toHaveLength(0)
  })

  it('só o administrador remove um anexo; sem escolher arquivo não anexa', () => {
    const { base, eng, admin } = pedidoAprovado()
    const r = registrarRecebimento(base, eng, 'obra-1', 1, { ...nota([{ itemId: 'a', quantidade: 10 }]), anexos: [arquivo('nota.pdf')] }, relogio)
    if (!r.ok) throw new Error(r.erro)
    const registro = r.base.recebimentos[0]!
    expect(removerAnexoRecebimento(r.base, eng, registro.id, registro.anexos[0]!.id).ok).toBe(false)
    const tirou = removerAnexoRecebimento(r.base, admin, registro.id, registro.anexos[0]!.id)
    expect(tirou.ok && tirou.base.recebimentos[0]!.anexos).toHaveLength(0)
    expect(anexarAoRecebimento(r.base, eng, registro.id, [], relogio).ok).toBe(false)
  })

  it('pedido que já recebeu material, ou foi encerrado, não abre revisão', () => {
    const { base, eng } = pedidoAprovado()
    expect(abrirRevisaoPedido(base, eng, 'obra-1', 1, relogio).ok).toBe(true)
    const um = receber(base, eng, nota([{ itemId: 'a', quantidade: 10 }]))
    const r = abrirRevisaoPedido(um, eng, 'obra-1', 1, relogio)
    expect(r.ok).toBe(false)
    const enc = encerrarPedido(base, eng, 'obra-1', 1, relogio)
    if (!enc.ok) throw new Error(enc.erro)
    expect(abrirRevisaoPedido(enc.base, eng, 'obra-1', 1, relogio).ok).toBe(false)
  })

  it('corrigir: quem registrou corrige no mesmo dia; outro dia só o administrador; os anexos e o preço ficam', () => {
    const { base, eng, admin } = pedidoAprovado()
    const r = registrarRecebimento(base, eng, 'obra-1', 1, { ...nota([{ itemId: 'a', quantidade: 10 }]), anexos: [arquivo('nota.pdf')] }, relogio)
    if (!r.ok) throw new Error(r.erro)
    const registro = r.base.recebimentos[0]!
    const certa = { ...nota([{ itemId: 'a', quantidade: 12 }], '777'), observacao: 'corrigida' }
    const c = corrigirRecebimento(r.base, eng, registro.id, certa, relogio)
    if (!c.ok) throw new Error(c.erro)
    const nova = c.base.recebimentos[0]!
    expect(nova).toMatchObject({ numeroDocumento: '777', observacao: 'corrigida' })
    expect(nova.corrigidoPorNome).toBeTruthy()
    expect(nova.itens[0]).toMatchObject({ quantidade: 12, precoLiquido: 32 })
    expect(nova.anexos).toHaveLength(1)
    expect(situacaoDoRecebimento(c.base, base.pedidos[0]!).itens[0]).toMatchObject({ recebido: 12, pendente: 38 })
    const amanha: Relogio = { novoId: relogio.novoId, agora: () => '2026-12-12T15:00:00.000Z' }
    expect(podeCorrigirRecebimento(r.base, eng, registro, amanha.agora())).toBe(false)
    expect(corrigirRecebimento(r.base, eng, registro.id, certa, amanha).ok).toBe(false)
    expect(corrigirRecebimento(r.base, admin, registro.id, certa, amanha).ok).toBe(true)
  })

  it('corrigir guarda o que era antes, avisa o administrador e some o aviso quando ele confere', () => {
    const { base, eng, admin } = pedidoAprovado()
    const r = receber(base, eng, nota([{ itemId: 'a', quantidade: 10 }], '111'))
    const registro = r.recebimentos[0]!
    const c = corrigirRecebimento(r, eng, registro.id, nota([{ itemId: 'a', quantidade: 12 }], '222'), relogio)
    if (!c.ok) throw new Error(c.erro)
    const nova = c.base.recebimentos[0]!
    expect(nova.correcoes).toHaveLength(1)
    expect(nova.correcoes![0]!.antes).toMatchObject({ numeroDocumento: '111' })
    expect(nova.correcoes![0]!.antes.itens[0]!.quantidade).toBe(10)
    expect(entregasComCorrecaoParaConferir(c.base, admin)).toHaveLength(1)
    expect(entregasComCorrecaoParaConferir(c.base, eng)).toHaveLength(0)
    expect(conferirCorrecoes(c.base, eng, registro.id, relogio).ok).toBe(false)
    const visto = conferirCorrecoes(c.base, admin, registro.id, relogio)
    if (!visto.ok) throw new Error(visto.erro)
    expect(entregasComCorrecaoParaConferir(visto.base, admin)).toHaveLength(0)
    const doAdmin = corrigirRecebimento(visto.base, admin, registro.id, nota([{ itemId: 'a', quantidade: 11 }], '333'), relogio)
    if (!doAdmin.ok) throw new Error(doAdmin.erro)
    expect(doAdmin.base.recebimentos[0]!.correcoes).toHaveLength(2)
    expect(entregasComCorrecaoParaConferir(doAdmin.base, admin)).toHaveLength(0)
  })

  it('com saída de estoque do material, só o administrador corrige a entrega', () => {
    const { base, eng, admin } = pedidoAprovado()
    const r = receber(base, eng, nota([{ itemId: 'a', quantidade: 10 }]))
    const registro = r.recebimentos[0]!
    expect(entregaTravada(r, registro)).toBe(false)
    const comSaida = { ...r, saidasEstoque: [{ id: 's1', obraId: 'obra-1', materialId: registro.itens[0]!.materialId!, nome: 'Cimento', unidade: 'SC', quantidade: 1, etapaId: 'e1', data: '2026-12-10', observacao: '', criadoEm: '2026-12-10T10:00:00.000Z', criadoPorId: eng, criadoPorNome: 'Eng' }] }
    expect(entregaTravada(comSaida, registro)).toBe(true)
    expect(podeCorrigirRecebimento(comSaida, eng, registro, relogio.agora())).toBe(false)
    expect(corrigirRecebimento(comSaida, eng, registro.id, nota([{ itemId: 'a', quantidade: 12 }]), relogio).ok).toBe(false)
    expect(podeCorrigirRecebimento(comSaida, admin, registro, relogio.agora())).toBe(true)
  })

  it('corrigir não passa do que falta chegar, e o número do documento não repete', () => {
    const { base, eng } = pedidoAprovado()
    const um = receber(base, eng, nota([{ itemId: 'a', quantidade: 10 }], '1'))
    const dois = receber(um, eng, nota([{ itemId: 'a', quantidade: 5 }], '2'))
    const segundo = dois.recebimentos[1]!
    expect(corrigirRecebimento(dois, eng, segundo.id, nota([{ itemId: 'a', quantidade: 41 }], '2'), relogio).ok).toBe(false)
    expect(corrigirRecebimento(dois, eng, segundo.id, nota([{ itemId: 'a', quantidade: 40 }], '2'), relogio).ok).toBe(true)
    expect(corrigirRecebimento(dois, eng, segundo.id, nota([{ itemId: 'a', quantidade: 5 }], '1'), relogio).ok).toBe(false)
  })

  it('corrigir mexe no estoque, e é recusado se o material já foi usado e o saldo ficaria negativo', () => {
    const { base, eng, admin } = pedidoAprovado()
    const r = receber(base, eng, nota([{ itemId: 'a', quantidade: 10 }]))
    const materialId = r.materiais[0]!.id
    const s = registrarSaida(r, eng, 'obra-1', { materialId, etapaId: 'fund', quantidade: 8, data: '2026-12-11', observacao: '' }, relogio)
    if (!s.ok) throw new Error(s.erro)
    const id = s.base.recebimentos[0]!.id
    expect(corrigirRecebimento(s.base, eng, id, nota([{ itemId: 'a', quantidade: 9 }]), relogio).ok).toBe(false)
    expect(corrigirRecebimento(s.base, admin, id, nota([{ itemId: 'a', quantidade: 5 }]), relogio).ok).toBe(false)
    expect(corrigirRecebimento(s.base, admin, id, nota([{ itemId: 'a', quantidade: 9 }]), relogio).ok).toBe(true)
  })

  it('consulta: junta notas, pedidos de venda e pedidos de compra, com filtro e busca', () => {
    const { base, eng } = pedidoAprovado()
    const r1 = registrarRecebimento(base, eng, 'obra-1', 1, { ...nota([{ itemId: 'a', quantidade: 10 }], 'NF-100'), anexos: [arquivo('nf.pdf')] }, relogio)
    if (!r1.ok) throw new Error(r1.erro)
    const r2 = registrarRecebimento(r1.base, eng, 'obra-1', 1, { ...nota([{ itemId: 'a', quantidade: 5 }], 'PV-7'), documento: 'pedido_venda' }, relogio)
    if (!r2.ok) throw new Error(r2.erro)
    const todos = documentosDeCompra(r2.base, 'obra-1')
    expect(todos.map((d) => d.tipo).sort()).toEqual(['nota_fiscal', 'pedido_compra', 'pedido_venda'])
    const nf = todos.find((d) => d.tipo === 'nota_fiscal')!
    expect(nf).toMatchObject({ titulo: 'Nota fiscal NF-100', valor: 320, semAnexo: false, fornecedor: 'Casa do Construtor' })
    expect(nf.anexos).toHaveLength(1)
    expect(todos.find((d) => d.tipo === 'pedido_venda')!.semAnexo).toBe(true)
    expect(filtrarDocumentosDeCompra(todos, 'nota_fiscal', '')).toHaveLength(1)
    expect(filtrarDocumentosDeCompra(todos, 'todos', 'pv-7')).toHaveLength(1)
    expect(filtrarDocumentosDeCompra(todos, 'todos', 'casa do')).toHaveLength(3)
    expect(filtrarDocumentosDeCompra(todos, 'pedido_compra', 'nada')).toHaveLength(0)
  })

  it('consulta por etapa: só entram os documentos com item para ela, com o valor dessa parte', () => {
    const { base, eng } = pedidoAprovado()
    // Item a vai para o estoque (50 x 32); item b (areia) também, neste cenário. Troca b para a Fundação antes de receber.
    const mudado = { ...base, pedidos: base.pedidos.map((p) => ({ ...p, itens: p.itens.map((i) => (i.id === 'b' ? { ...i, destino: { tipo: 'etapa' as const, etapaId: 'fund' } } : i)) })) }
    const r = registrarRecebimento(mudado, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 10 }, { itemId: 'b', quantidade: 2 }], 'NF-1'), relogio)
    if (!r.ok) throw new Error(r.erro)
    const todos = documentosDeCompra(r.base, 'obra-1')
    const nf = filtrarDocumentosDeCompra(todos, 'nota_fiscal', '', 'etapa:fund')
    expect(nf).toHaveLength(1)
    expect(nf[0]!.valor).toBe(20)
    expect(filtrarDocumentosDeCompra(todos, 'nota_fiscal', '', 'estoque')[0]!.valor).toBe(320)
    expect(filtrarDocumentosDeCompra(todos, 'todos', '', 'etapa:fund').some((d) => d.tipo === 'pedido_compra')).toBe(true)
    expect(filtrarDocumentosDeCompra(todos, 'todos', '', 'etapa:alv')).toHaveLength(0)
  })
  it('o valor da nota é opcional, guardado só se maior que zero, e dá para conferir com o pedido', () => {
    const { base, eng } = pedidoAprovado()
    const sem = registrarRecebimento(base, eng, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 10 }], 'NF-1'), relogio)
    if (!sem.ok) throw new Error(sem.erro)
    expect(sem.base.recebimentos[0]!.valorDocumento).toBeUndefined()
    const com = registrarRecebimento(base, eng, 'obra-1', 1, { ...nota([{ itemId: 'a', quantidade: 10 }], 'NF-2'), valorDocumento: 330.5 }, relogio)
    if (!com.ok) throw new Error(com.erro)
    const registro = com.base.recebimentos[0]!
    expect(registro.valorDocumento).toBe(330.5)
    expect(valorPeloPedidoDaEntrega(registro)).toBe(320)
    expect(registrarRecebimento(base, eng, 'obra-1', 1, { ...nota([{ itemId: 'a', quantidade: 10 }], 'NF-3'), valorDocumento: -5 }, relogio).ok).toBe(false)
    const corrigida = corrigirRecebimento(com.base, eng, registro.id, { ...nota([{ itemId: 'a', quantidade: 10 }], 'NF-2'), valorDocumento: null }, relogio)
    if (!corrigida.ok) throw new Error(corrigida.erro)
    expect(corrigida.base.recebimentos[0]!.valorDocumento).toBeUndefined()
  })
  it('nota com valor diferente gera pendência de conferência para o administrador, e a correção a reabre', () => {
    const { base, eng } = pedidoAprovado()
    const admin = base.usuarios.find((u) => u.administradorGeral)!
    const r = registrarRecebimento(base, eng, 'obra-1', 1, { ...nota([{ itemId: 'a', quantidade: 10 }], 'NF-9'), valorDocumento: 400 }, relogio)
    if (!r.ok) throw new Error(r.erro)
    const registro = r.base.recebimentos[0]!
    expect(diferencaDaNota(registro)).toBe(80)
    expect(entregasComDiferenca(r.base, eng)).toHaveLength(0)
    expect(entregasComDiferenca(r.base, admin.id)).toHaveLength(1)
    expect(conferirDiferencaDaNota(r.base, eng, registro.id, relogio).ok).toBe(false)
    const conferida = conferirDiferencaDaNota(r.base, admin.id, registro.id, relogio)
    if (!conferida.ok) throw new Error(conferida.erro)
    expect(entregasComDiferenca(conferida.base, admin.id)).toHaveLength(0)
    expect(conferida.base.recebimentos[0]!.diferencaConferida?.porNome).toBe(admin.nome)
    const refeita = corrigirRecebimento(conferida.base, admin.id, registro.id, { ...nota([{ itemId: 'a', quantidade: 10 }], 'NF-9'), valorDocumento: 410 }, relogio)
    if (!refeita.ok) throw new Error(refeita.erro)
    expect(entregasComDiferenca(refeita.base, admin.id)).toHaveLength(1)
    const bate = registrarRecebimento(base, eng, 'obra-1', 1, { ...nota([{ itemId: 'a', quantidade: 10 }], 'NF-10'), valorDocumento: 320 }, relogio)
    if (!bate.ok) throw new Error(bate.erro)
    expect(entregasComDiferenca(bate.base, admin.id)).toHaveLength(0)
    expect(conferirDiferencaDaNota(bate.base, admin.id, bate.base.recebimentos[0]!.id, relogio).ok).toBe(false)
  })
  it('quem registrou acerta só o valor da nota enquanto há diferença, mesmo em outro dia; o alerta vai para ele', () => {
    const { base, eng } = pedidoAprovado()
    const admin = base.usuarios.find((u) => u.administradorGeral)!
    const r = registrarRecebimento(base, eng, 'obra-1', 1, { ...nota([{ itemId: 'a', quantidade: 10 }], 'NF-20'), valorDocumento: 3200 }, relogio)
    if (!r.ok) throw new Error(r.erro)
    const registro = r.base.recebimentos[0]!
    const outroDia: Relogio = { agora: () => '2026-12-20T10:00:00Z', novoId: relogio.novoId }
    expect(entregasParaConferirOValorDigitado(r.base, eng)).toHaveLength(1)
    expect(entregasParaConferirOValorDigitado(r.base, admin.id)).toHaveLength(0)
    expect(podeCorrigirValorDaNota(r.base, eng, registro)).toBe(true)
    expect(corrigirValorDaNota(r.base, 'outro-usuario', registro.id, 320, outroDia).ok).toBe(false)
    const certa = corrigirValorDaNota(r.base, eng, registro.id, 320, outroDia)
    if (!certa.ok) throw new Error(certa.erro)
    expect(certa.base.recebimentos[0]!.valorDocumento).toBe(320)
    expect(certa.base.recebimentos[0]!.itens).toEqual(registro.itens)
    expect(entregasParaConferirOValorDigitado(certa.base, eng)).toHaveLength(0)
    expect(entregasComDiferenca(certa.base, admin.id)).toHaveLength(0)
    expect(corrigirValorDaNota(certa.base, eng, registro.id, 999, outroDia).ok).toBe(false)
  })
  it('o administrador pede a correção; o engenheiro é alertado, corrige em qualquer dia ou responde que não há erro', () => {
    const { base, eng } = pedidoAprovado()
    const admin = base.usuarios.find((u) => u.administradorGeral)!
    const r = registrarRecebimento(base, admin.id, 'obra-1', 1, { ...nota([{ itemId: 'a', quantidade: 10 }], 'NF-30'), valorDocumento: 400 }, relogio)
    if (!r.ok) throw new Error(r.erro)
    const id = r.base.recebimentos[0]!.id
    const outroDia: Relogio = { agora: () => '2026-12-25T10:00:00Z', novoId: relogio.novoId }
    expect(podeCorrigirRecebimento(r.base, eng, r.base.recebimentos[0]!, outroDia.agora())).toBe(false)
    expect(pedirCorrecaoDaEntrega(r.base, eng, id, 'confira', relogio).ok).toBe(false)
    expect(pedirCorrecaoDaEntrega(r.base, admin.id, id, '   ', relogio).ok).toBe(false)
    const pedida = pedirCorrecaoDaEntrega(r.base, admin.id, id, 'Confira o valor da nota', relogio)
    if (!pedida.ok) throw new Error(pedida.erro)
    expect(pedirCorrecaoDaEntrega(pedida.base, admin.id, id, 'de novo', relogio).ok).toBe(false)
    expect(correcoesPedidasAoEngenheiro(pedida.base, eng)).toHaveLength(1)
    expect(correcoesPedidasAoEngenheiro(pedida.base, admin.id)).toHaveLength(0)
    expect(podeCorrigirRecebimento(pedida.base, eng, pedida.base.recebimentos[0]!, outroDia.agora())).toBe(true)
    // corrigir encerra o pedido de correção
    const corrigida = corrigirRecebimento(pedida.base, eng, id, { ...nota([{ itemId: 'a', quantidade: 10 }], 'NF-30'), valorDocumento: 320 }, outroDia)
    if (!corrigida.ok) throw new Error(corrigida.erro)
    expect(corrigida.base.recebimentos[0]!.correcaoPedida).toBeUndefined()
    expect(correcoesPedidasAoEngenheiro(corrigida.base, eng)).toHaveLength(0)
    // responder que não há erro tira o alerta do engenheiro e deixa o pedido registrado
    expect(responderQueNaoHaErro(pedida.base, eng, id, '', relogio).ok).toBe(false)
    const resposta = responderQueNaoHaErro(pedida.base, eng, id, 'A nota inclui o frete', relogio)
    if (!resposta.ok) throw new Error(resposta.erro)
    expect(correcoesPedidasAoEngenheiro(resposta.base, eng)).toHaveLength(0)
    expect(resposta.base.recebimentos[0]!.correcaoPedida?.semErro?.texto).toBe('A nota inclui o frete')
    expect(responderQueNaoHaErro(resposta.base, eng, id, 'outra', relogio).ok).toBe(false)
    // depois da resposta, o administrador pode pedir de novo, e o engenheiro volta a ser alertado
    const denovo = pedirCorrecaoDaEntrega(resposta.base, admin.id, id, 'Mesmo assim, confira com a nota', relogio)
    if (!denovo.ok) throw new Error(denovo.erro)
    expect(denovo.base.recebimentos[0]!.correcaoPedida?.semErro).toBeUndefined()
    expect(denovo.base.recebimentos[0]!.correcaoPedida?.recado).toBe('Mesmo assim, confira com a nota')
    expect(correcoesPedidasAoEngenheiro(denovo.base, eng)).toHaveLength(1)
    expect(pedirCorrecaoDaEntrega(denovo.base, admin.id, id, 'e outra', relogio).ok).toBe(false)
    // cancelar
    expect(cancelarPedidoDeCorrecao(pedida.base, eng, id).ok).toBe(false)
    const cancelada = cancelarPedidoDeCorrecao(resposta.base, admin.id, id)
    if (!cancelada.ok) throw new Error(cancelada.erro)
    expect(cancelada.base.recebimentos[0]!.correcaoPedida).toBeUndefined()
  })
  it('o alerta de correção pedida aparece na lista de alertas do engenheiro, mesmo com a entrega registrada pelo administrador', () => {
    const { base, eng, admin } = pedidoAprovado()
    const r = receber(base, admin, { ...nota([{ itemId: 'a', quantidade: 10 }], 'NF-40'), valorDocumento: 400 })
    const depois: Relogio = { novoId: relogio.novoId, agora: () => '2026-12-10T13:00:00.000Z' }
    const pedida = pedirCorrecaoDaEntrega(r, admin, r.recebimentos[0]!.id, 'CORRIGIR O VALOR', depois)
    if (!pedida.ok) throw new Error(pedida.erro)
    const alertasDe = (b: BaseDados, id: string) => {
      const usuario = b.usuarios.find((u) => u.id === id)!
      return alertasDoUsuario(b, usuario, b.perfis.find((x) => x.id === usuario.perfilId)!, '2026-12-10')
    }
    const doEngenheiro = alertasDe(pedida.base, eng).find((a) => a.id.startsWith('recebimento-correcao-pedida-'))
    expect(doEngenheiro?.titulo).toContain('Correção pedida')
    expect(doEngenheiro?.detalhe).toContain('CORRIGIR O VALOR')
    expect(doEngenheiro?.rotulo).toBe('Corrigir')
    expect(alertasDe(pedida.base, eng)[0]!.id).toBe(doEngenheiro!.id)
    expect(alertasDe(pedida.base, admin).some((a) => a.id.startsWith('recebimento-correcao-pedida-'))).toBe(false)
  })
})

describe('encarregado que só dá entrada no material', () => {
  function comEncarregado(recebimentoLigado = true) {
    const { base, admin, pedidoId } = pedidoAprovado()
    const perfil = base.perfis.find((x) => x.codigo === 'encarregado')!
    const enc = { ...base.usuarios.find((u) => u.administradorGeral)!, id: 'enc', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
    const perfis = base.perfis.map((x) => (x.id === perfil.id ? { ...x, permissoes: { ...x.permissoes, recebimento: { ...x.permissoes.recebimento, lancar: recebimentoLigado } } } : x))
    return { base: { ...base, perfis, usuarios: [...base.usuarios, enc] }, enc: 'enc', admin, pedidoId }
  }

  it('recebe o material de um pedido sem poder criar, editar nem aprovar pedido', () => {
    const { base, enc } = comEncarregado()
    expect(registrarRecebimento(base, enc, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 10 }]), relogio).ok).toBe(true)
    expect(podeEditarPedido(base, enc, 'obra-1')).toBe(false)
    expect(podeAprovarPedido(base, enc, 'obra-1')).toBe(false)
    expect(podeVerPedido(base, enc, 'obra-1')).toBe(false)
    expect(podeConsultarCompras(base, enc, 'obra-1')).toBe(true)
    expect(podeVerContratos(base, enc, 'obra-1')).toBe(false)
    expect(podeVerDespesas(base, enc, 'obra-1')).toBe(false)
    expect(podeVerEstoque(base, enc, 'obra-1')).toBe(true)
    expect(podeMovimentarEstoque(base, enc, 'obra-1')).toBe(false)
    const entrada: EntradaPedido = { fornecedorId: 'forn', itens: [item('z', base.pedidos[0]!.itens[0]!.materialId, 1, 1)], desconto: 0, observacao: '', pagamento: avista([item('z', base.pedidos[0]!.itens[0]!.materialId, 1, 1)]) }
    expect(salvarPedido(base, enc, 'obra-1', null, entrada, relogio).ok).toBe(false)
    expect(salvarPedido(base, enc, 'obra-1', 1, entrada, relogio).ok).toBe(false)
  })

  it('com o recebimento desligado, vê o pedido mas não dá entrada', () => {
    const { base, enc } = comEncarregado(false)
    expect(podeConsultarCompras(base, enc, 'obra-1')).toBe(true)
    expect(registrarRecebimento(base, enc, 'obra-1', 1, nota([{ itemId: 'a', quantidade: 10 }]), relogio).ok).toBe(false)
  })
})
