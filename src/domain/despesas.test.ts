import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { avisosDeOrcamento } from '@/domain/avisosOrcamento'
import { excluirCategoria, salvarGrupo } from '@/domain/categoriasDespesa'
import { ID_CATEGORIA_DIARIAS, nomesDeDiaria,
  anexarADespesa, definirLimiteMensal, limiteMensalDoEngenheiro, reembolsar, reembolsosPendentes, usadoNoMes, definirVisaoDasContas, podeVerContaAPagar, visaoDasContas, despesasDaObra, despesasSemComprovante, dispensarComprovante, excluirDespesa, filtrarDespesas, destaqueDaConta, contasAPagar, contasEmAtencao, darBaixa, desfazerBaixa, desfazerReembolso, mesesComDespesa, nomeDoMes, removerAnexoDaDespesa, salvarDespesa, somarMeses, ultimaDaCategoria, despesaDoMesNaCategoria,
} from '@/domain/despesas'
import { resumoDeDespesas } from '@/domain/resumoDespesas'
import type { ArquivoRevisao, BaseDados, Relogio } from '@/domain/tipos'

let n = 0
const relogio: Relogio = { agora: () => '2026-12-12T10:00:00.000Z', novoId: () => `id-${++n}` } as Relogio
const arquivo: ArquivoRevisao = { nomeArquivo: 'nota.pdf', mime: 'application/pdf', tamanho: 10, uri: 'file:///nota.pdf' } as ArquivoRevisao

/** A categoria de diárias vem do cadastro da nuvem; no teste, entra uma cópia com o mesmo id. */
function comCategoriaDeDiarias(base: BaseDados): BaseDados {
  const modelo = base.categoriasDespesa.find((item) => item.id === 'c1')!
  return { ...base, categoriasDespesa: [...base.categoriasDespesa, { ...modelo, id: ID_CATEGORIA_DIARIAS, nome: 'Diaristas e serviços avulsos' }] }
}

function cenario() {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const eng = { ...admin, id: 'eng', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
  const base: BaseDados = {
    ...inicial, usuarios: [...inicial.usuarios, eng],
    obras: [...inicial.obras, { ...inicial.obras[0], id: 'obra-1', nome: 'Obra 1', limiteMensalEngenheiro: 1_000_000 }],
    gruposDespesa: [{ id: 'g1', nome: 'Terreno', uso: 'obra' }, { id: 'g2', nome: 'Empresa', uso: 'empresa' }],
    categoriasDespesa: [{ id: 'c1', grupoId: 'g1', nome: 'ITBI' }, { id: 'c2', grupoId: 'g2', nome: 'Contabilidade' }],
  }
  return { base, admin: admin.id, eng: 'eng' }
}
const pago = { pagoPorEngenheiro: true, anexos: [arquivo] }
const entrada = { categoriaId: 'c1', descricao: 'ITBI do lote', valor: 1500, data: '2026-01-10', recebedor: 'Prefeitura', etapaId: null, observacao: '' }

describe('despesas da obra', () => {
  it('despesa lançada depois da conclusão da obra é pós-obra e aparece à parte no resumo', () => {
    const { base, admin } = cenario()
    const antes = salvarDespesa(base, admin, 'obra-1', null, { ...entrada, categoriaId: 'c1' }, relogio)
    if (!antes.ok) throw new Error(antes.erro)
    expect(antes.base.despesas.every((d) => !d.posObra)).toBe(true)
    const concluida: BaseDados = { ...antes.base, obras: antes.base.obras.map((o) => (o.id === 'obra-1' ? { ...o, status: 'OBRA CONCLUÍDA' as const } : o)) }
    const depois = salvarDespesa(concluida, admin, 'obra-1', null, { ...entrada, descricao: 'Repintar o apto 101', valor: 800 }, relogio)
    if (!depois.ok) throw new Error(depois.erro)
    expect(depois.base.despesas.filter((d) => d.posObra)).toHaveLength(1)
    expect(depois.base.despesas.find((d) => d.posObra)?.valor).toBe(800)
    const resumo = resumoDeDespesas(depois.base, 'obra-1', '')
    expect(resumo.posObra).toEqual({ pago: 800, aPagar: 0 })
    expect(resumo.pago).toBe(2300)
  })

  it('a diária pede etapa e o nome de quem recebeu, sem precisar de cadastro', () => {
    const { base, admin } = cenario()
    const comDiarias = comCategoriaDeDiarias(base)
    const comEtapa: BaseDados = { ...comDiarias, pessoas: [], etapas: [{ id: 'e1', obraId: 'obra-1', nome: 'Fundação' } as unknown as BaseDados['etapas'][number]] }
    const diaria = { ...entrada, categoriaId: ID_CATEGORIA_DIARIAS, recebedor: '' }
    const semNada = salvarDespesa(comEtapa, admin, 'obra-1', null, diaria, relogio)
    expect(semNada.ok ? {} : semNada.erros).toMatchObject({ recebedor: expect.any(String), etapaId: expect.any(String) })
    const certa = salvarDespesa(comEtapa, admin, 'obra-1', null, { ...diaria, recebedor: ' João  servente ', etapaId: 'e1' }, relogio)
    if (!certa.ok) throw new Error(certa.erro)
    expect(certa.base.despesas.at(-1)).toMatchObject({ diaria: true, recebedor: 'João servente', etapaId: 'e1' })
    expect(nomesDeDiaria(certa.base, 'obra-1')).toEqual(['João servente'])
    const corrigida = salvarDespesa(certa.base, admin, 'obra-1', certa.id!, { ...entrada, categoriaId: 'c1' }, relogio)
    if (!corrigida.ok) throw new Error(corrigida.erro)
    expect(corrigida.base.despesas.at(-1)!.diaria).toBeUndefined()
  })

  it('a diária de pós-obra não pede etapa nem guarda a que vier', () => {
    const { base, admin } = cenario()
    const concluida: BaseDados = { ...comCategoriaDeDiarias(base), obras: base.obras.map((o) => (o.id === 'obra-1' ? { ...o, status: 'OBRA CONCLUÍDA' as const } : o)) }
    const r = salvarDespesa(concluida, admin, 'obra-1', null, { ...entrada, categoriaId: ID_CATEGORIA_DIARIAS, recebedor: 'Zé', etapaId: null }, relogio)
    if (!r.ok) throw new Error(r.erro)
    expect(r.base.despesas.at(-1)).toMatchObject({ diaria: true, posObra: true, etapaId: null })
  })

  it('o engenheiro lança com categoria; categoria de empresa ou inexistente é recusada; valor e data obrigatórios', () => {
    const { base, eng } = cenario()
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...entrada, ...pago }, relogio).ok).toBe(true)
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...entrada, ...pago, categoriaId: '' }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...entrada, ...pago, categoriaId: 'c2' }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...entrada, ...pago, valor: 0 }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...entrada, ...pago, data: '' }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...entrada, ...pago, mesReferencia: '2026-13' }, relogio).ok).toBe(false)
  })

  it('só o administrador corrige, exclui, remove anexo e dispensa; o engenheiro acrescenta anexo', () => {
    const { base, admin, eng } = cenario()
    const lancada = salvarDespesa(base, eng, 'obra-1', null, { ...entrada, ...pago }, relogio)
    if (!lancada.ok) throw new Error(lancada.erro)
    const id = lancada.id!
    expect(salvarDespesa(lancada.base, eng, 'obra-1', id, { ...entrada, valor: 9 }, relogio).ok).toBe(false)
    expect(excluirDespesa(lancada.base, eng, id).ok).toBe(false)
    expect(dispensarComprovante(lancada.base, eng, id, true, relogio).ok).toBe(false)
    const anexoId = lancada.base.despesas[0].anexos[0].id
    expect(removerAnexoDaDespesa(lancada.base, eng, id, anexoId).ok).toBe(false)
    expect(anexarADespesa(lancada.base, eng, id, [arquivo], relogio).ok).toBe(true)
    expect(salvarDespesa(lancada.base, admin, 'obra-1', id, { ...entrada, valor: 9 }, relogio).ok).toBe(true)
    expect(removerAnexoDaDespesa(lancada.base, admin, id, anexoId).ok).toBe(true)
    expect(excluirDespesa(lancada.base, admin, id).ok).toBe(true)
  })

  it('despesa sem arquivo gera alerta ao administrador até anexar ou dispensar; o engenheiro não recebe', () => {
    const { base, admin, eng } = cenario()
    const lancada = salvarDespesa(base, admin, 'obra-1', null, entrada, relogio)
    if (!lancada.ok) throw new Error(lancada.erro)
    const id = lancada.id!
    expect(despesasSemComprovante(lancada.base, admin)).toHaveLength(1)
    expect(despesasSemComprovante(lancada.base, eng)).toHaveLength(0)
    const anexada = anexarADespesa(lancada.base, eng, id, [arquivo], relogio)
    if (!anexada.ok) throw new Error(anexada.erro)
    expect(despesasSemComprovante(anexada.base, admin)).toHaveLength(0)
    const dispensada = dispensarComprovante(lancada.base, admin, id, true, relogio)
    if (!dispensada.ok) throw new Error(dispensada.erro)
    expect(despesasSemComprovante(dispensada.base, admin)).toHaveLength(0)
    const volta = dispensarComprovante(dispensada.base, admin, id, false, relogio)
    if (!volta.ok) throw new Error(volta.erro)
    expect(despesasSemComprovante(volta.base, admin)).toHaveLength(1)
    const perfilAdmin = base.perfis.find((p) => p.id === base.usuarios.find((u) => u.id === admin)!.perfilId)!
    expect(alertasDoUsuario(lancada.base, base.usuarios.find((u) => u.id === admin)!, perfilAdmin, '2026-12-12').some((a) => a.id === `despesa-sem-comprovante-${id}`)).toBe(true)
  })

  it('filtra por comprovante, grupo, categoria, etapa, período e busca sem acento', () => {
    const { base, eng, admin } = cenario()
    const a = salvarDespesa(base, eng, 'obra-1', null, { ...entrada, ...pago }, relogio)
    if (!a.ok) throw new Error(a.erro)
    const b = salvarDespesa(a.base, admin, 'obra-1', null, { ...entrada, descricao: 'Certidão', data: '2026-03-01', valor: 200 }, relogio)
    if (!b.ok) throw new Error(b.erro)
    const linhas = despesasDaObra(b.base, 'obra-1')
    const vazio = { comprovante: 'todos', busca: '', grupoId: '', categoriaId: '', etapaId: '', de: '', ate: '' } as const
    expect(linhas.map((l) => l.despesa.descricao)).toEqual(['ITBI · ref. março de 2026 · Certidão', 'ITBI · ref. janeiro de 2026 · ITBI do lote'])
    expect(filtrarDespesas(linhas, { ...vazio, comprovante: 'sem' })).toHaveLength(1)
    expect(filtrarDespesas(linhas, { ...vazio, comprovante: 'com' })).toHaveLength(1)
    expect(filtrarDespesas(linhas, { ...vazio, busca: 'certidao' })).toHaveLength(1)
    expect(filtrarDespesas(linhas, { ...vazio, grupoId: 'g1' })).toHaveLength(2)
    expect(filtrarDespesas(linhas, { ...vazio, categoriaId: 'c2' })).toHaveLength(0)
    expect(filtrarDespesas(linhas, { ...vazio, etapaId: 'geral' })).toHaveLength(2)
    expect(filtrarDespesas(linhas, { ...vazio, de: '2026-02-01' })).toHaveLength(1)
    expect(filtrarDespesas(linhas, { ...vazio, ate: '2026-02-01' })).toHaveLength(1)
    expect(mesesComDespesa(linhas)).toEqual(['2026-01', '2026-03'])
    expect(nomeDoMes('2026-03')).toBe('março de 2026')
    expect(filtrarDespesas(linhas, { ...vazio, mes: '2026-03' }).map((l) => l.despesa.descricao)).toEqual(['ITBI · ref. março de 2026 · Certidão'])
    expect(filtrarDespesas(linhas, { ...vazio, mes: '2026-01', de: '2026-03-01' })).toHaveLength(1)
  })

  it('despesa da empresa: só o administrador, só categorias de empresa, sem etapa, e entra no alerta e nas categorias', () => {
    const { base, admin, eng } = cenario()
    const empresa = { ...entrada, categoriaId: 'c2', descricao: 'Contador', etapaId: 'qualquer' }
    expect(salvarDespesa(base, eng, null, null, empresa, relogio).ok).toBe(false)
    expect(salvarDespesa(base, admin, null, null, { ...empresa, categoriaId: 'c1' }, relogio).ok).toBe(false)
    const lancada = salvarDespesa(base, admin, null, null, empresa, relogio)
    if (!lancada.ok) throw new Error(lancada.erro)
    const id = lancada.id!
    expect(lancada.base.despesas[0]).toMatchObject({ obraId: null, etapaId: null })
    expect(despesasDaObra(lancada.base, null)).toHaveLength(1)
    expect(despesasDaObra(lancada.base, 'obra-1')).toHaveLength(0)
    expect(despesasSemComprovante(lancada.base, admin)).toHaveLength(1)
    expect(despesasSemComprovante(lancada.base, eng)).toHaveLength(0)
    expect(anexarADespesa(lancada.base, eng, id, [arquivo], relogio).ok).toBe(false)
    expect(excluirDespesa(lancada.base, eng, id).ok).toBe(false)
    expect(anexarADespesa(lancada.base, admin, id, [arquivo], relogio).ok).toBe(true)
    expect(dispensarComprovante(lancada.base, admin, id, true, relogio).ok).toBe(true)
    expect(salvarGrupo(lancada.base, admin, { id: 'g2', nome: 'Empresa', uso: 'obra' }, relogio.novoId).ok).toBe(false)
    expect(excluirDespesa(lancada.base, admin, id).ok).toBe(true)
  })

  it('o texto da despesa sai padronizado, com o mês de referência, e a repetição avisa e copia', () => {
    const { base, eng } = cenario()
    const a = salvarDespesa(base, eng, 'obra-1', null, { ...entrada, ...pago, descricao: '', data: '2026-12-05', mesReferencia: '2026-11' }, relogio)
    if (!a.ok) throw new Error(a.erro)
    expect(a.base.despesas[0]).toMatchObject({ descricao: 'ITBI · ref. novembro de 2026', mesReferencia: '2026-11', data: '2026-12-05' })
    const b = salvarDespesa(a.base, eng, 'obra-1', null, { ...entrada, ...pago, descricao: '  contrato   12 ', data: '2027-01-05' }, relogio)
    if (!b.ok) throw new Error(b.erro)
    expect(b.base.despesas[1]).toMatchObject({ descricao: 'ITBI · ref. janeiro de 2027 · contrato 12', mesReferencia: '2027-01' })
    expect(despesaDoMesNaCategoria(b.base, 'obra-1', 'c1', '2026-11')?.id).toBe(a.id)
    expect(despesaDoMesNaCategoria(b.base, 'obra-1', 'c1', '2026-11', a.id)).toBeNull()
    expect(despesaDoMesNaCategoria(b.base, 'obra-1', 'c1', '2026-12')).toBeNull()
    expect(ultimaDaCategoria(b.base, 'obra-1', 'c1')?.id).toBe(b.id)
    expect(somarMeses('2026-12', 1)).toBe('2027-01')
    expect(somarMeses('2026-01', -1)).toBe('2025-12')
    const linhas = despesasDaObra(b.base, 'obra-1')
    const vazio = { comprovante: 'todos', busca: '', grupoId: '', categoriaId: '', etapaId: '', de: '', ate: '' } as const
    expect(filtrarDespesas(linhas, { ...vazio, mes: '2026-11' })).toHaveLength(1)
    expect(filtrarDespesas(linhas, { ...vazio, mes: '2026-12' })).toHaveLength(0)
    expect(mesesComDespesa(linhas)).toEqual(['2026-11', '2027-01'])
  })

  it('contas a pagar: o administrador lança, parcela, aparece no alerta, e a baixa vira despesa paga', () => {
    const { base, admin, eng } = cenario()
    const conta = { ...entrada, aPagar: true, vencimento: '2026-12-20', descricao: 'boleto' }
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...conta }, relogio).ok).toBe(false) // o engenheiro precisa anexar a conta
    expect(salvarDespesa(base, admin, 'obra-1', null, { ...conta, vencimento: '' }, relogio).ok).toBe(false)
    const tres = [{ vencimento: '2026-12-20', valor: 100 }, { vencimento: '2027-01-25', valor: 150 }, { vencimento: '2027-03-10', valor: 80 }]
    expect(salvarDespesa(base, admin, 'obra-1', null, { ...conta, valor: 105, parcelasLista: [tres[0], { vencimento: '', valor: 5 }] }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, admin, 'obra-1', null, { ...conta, valor: 100, parcelasLista: [tres[0], { vencimento: '2027-01-25', valor: 0 }] }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, admin, 'obra-1', null, { ...conta, valor: 300, parcelasLista: tres }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, admin, 'obra-1', null, { ...conta, valor: 330, parcelasLista: tres }, relogio).ok).toBe(true)
    const lancada = salvarDespesa(base, admin, 'obra-1', null, { ...conta, valor: 330, parcelasLista: tres }, relogio)
    if (!lancada.ok) throw new Error(lancada.erro)
    const contas = lancada.base.despesas
    expect(contas.map((c) => c.vencimento)).toEqual(['2026-12-20', '2027-01-25', '2027-03-10'])
    expect(contas.map((c) => c.valor)).toEqual([100, 150, 80])
    expect(contas.map((c) => c.descricao)).toEqual(['ITBI · ref. dezembro de 2026 · boleto (1/3)', 'ITBI · ref. janeiro de 2027 · boleto (2/3)', 'ITBI · ref. março de 2027 · boleto (3/3)'])
    expect(contas.every((c) => c.situacao === 'a_pagar' && c.data === c.vencimento)).toBe(true)
    // visibilidade: com a opção padrão da obra o engenheiro vê as três, e com 'lancadas' não vê as do administrador
    expect(contasAPagar(lancada.base, eng, '2026-12-15')).toHaveLength(3)
    const soDele = definirVisaoDasContas(lancada.base, admin, 'obra-1', 'lancadas')
    if (!soDele.ok) throw new Error(soDele.erro)
    expect(contasAPagar(soDele.base, eng, '2026-12-15')).toHaveLength(0)
    expect(despesasDaObra(lancada.base, 'obra-1', false)).toHaveLength(0)
    expect(despesasSemComprovante(lancada.base, admin)).toHaveLength(0)
    expect(contasAPagar(lancada.base, admin, '2026-12-15').map((c) => c.dias)).toEqual([5, 41, 85])
    expect(contasEmAtencao(lancada.base, admin, '2026-12-15')).toHaveLength(1)
    expect(contasEmAtencao(lancada.base, admin, '2026-12-14')).toHaveLength(0)
    expect(contasEmAtencao(lancada.base, admin, '2026-12-22')[0].dias).toBe(-2)
    // baixa
    const id = contas[0].id
    expect(darBaixa(lancada.base, eng, id, { data: '2026-12-18', valor: 100 }, relogio).ok).toBe(false)
    expect(darBaixa(lancada.base, admin, id, { data: '', valor: 100 }, relogio).ok).toBe(false)
    const paga = darBaixa(lancada.base, admin, id, { data: '2026-12-18', valor: 105.5, anexos: [arquivo] }, relogio)
    if (!paga.ok) throw new Error(paga.erro)
    expect(paga.base.despesas[0]).toMatchObject({ valor: 105.5, valorOriginal: 100, data: '2026-12-18', vencimento: '2026-12-20' })
    expect(paga.base.despesas[0].situacao).toBe('paga')
    expect(paga.base.despesas[0].anexos).toHaveLength(1)
    expect(darBaixa(paga.base, admin, id, { data: '2026-12-18', valor: 1 }, relogio).ok).toBe(false)
    expect(contasAPagar(paga.base, admin, '2026-12-15')).toHaveLength(2)
    // a lista traz as contas a pagar primeiro, da que vence antes à que vence depois, e as pagas por último
    const paga2 = salvarDespesa(lancada.base, admin, 'obra-1', null, { ...entrada, descricao: 'paga', data: '2026-12-01' }, relogio)
    if (!paga2.ok) throw new Error(paga2.erro)
    expect(despesasDaObra(paga2.base, 'obra-1').map((l) => l.despesa.vencimento ?? 'paga')).toEqual(['2026-12-20', '2027-01-25', '2027-03-10', 'paga'])
    // sem comprovante conta só depois de paga
    const semArquivo = darBaixa(lancada.base, admin, contas[1].id, { data: '2026-12-18', valor: 100 }, relogio)
    if (!semArquivo.ok) throw new Error(semArquivo.erro)
    expect(despesasSemComprovante(semArquivo.base, admin)).toHaveLength(1)
    // filtro de situação na lista
    const vazio = { comprovante: 'todos', busca: '', grupoId: '', categoriaId: '', etapaId: '', de: '', ate: '' } as const
    const linhas = despesasDaObra(lancada.base, 'obra-1')
    expect(filtrarDespesas(linhas, { ...vazio, comprovante: 'a_pagar' })).toHaveLength(3)
    expect(filtrarDespesas(linhas, { ...vazio, comprovante: 'sem' })).toHaveLength(0)
    // a correção mantém a conta a pagar e o texto da parcela
    const corrigida = salvarDespesa(lancada.base, admin, 'obra-1', id, { ...conta, vencimento: '2026-12-22', valor: 90 }, relogio)
    if (!corrigida.ok) throw new Error(corrigida.erro)
    expect(corrigida.base.despesas[0]).toMatchObject({ situacao: 'a_pagar', vencimento: '2026-12-22', data: '2026-12-22', descricao: 'ITBI · ref. dezembro de 2026 · boleto (1/3)' })
    // empresa
    const daEmpresa = salvarDespesa(base, admin, null, null, { ...entrada, categoriaId: 'c2', aPagar: true, vencimento: '2026-12-10' }, relogio)
    expect(daEmpresa.ok).toBe(true)
  })

  it('alerta de conta a pagar: aparece 5 dias antes, no dia e vencida; some na baixa; o engenheiro recebe conforme a opção da obra', () => {
    const { base, admin, eng } = cenario()
    const lancada = salvarDespesa(base, admin, 'obra-1', null, { ...entrada, aPagar: true, vencimento: '2026-12-20', descricao: 'boleto' }, relogio)
    if (!lancada.ok) throw new Error(lancada.erro)
    const usuarioAdmin = base.usuarios.find((u) => u.id === admin)!
    const perfilAdmin = base.perfis.find((p) => p.id === usuarioAdmin.perfilId)!
    const usuarioEng = base.usuarios.find((u) => u.id === eng)!
    const perfilEng = base.perfis.find((p) => p.id === usuarioEng.perfilId)!
    const alertas = (hoje: string) => alertasDoUsuario(lancada.base, usuarioAdmin, perfilAdmin, hoje).filter((a) => a.id.startsWith('conta-a-pagar-'))
    expect(alertas('2026-12-14')).toHaveLength(0)
    expect(alertas('2026-12-15')[0]).toMatchObject({ titulo: expect.stringContaining('vence em 5 dias'), grave: false })
    expect(alertas('2026-12-20')[0]).toMatchObject({ titulo: expect.stringContaining('vence hoje'), grave: true })
    expect(alertas('2026-12-15')[0].destaque).toBe('proxima')
    expect(alertas('2026-12-20')[0].destaque).toBe('proxima')
    expect(alertas('2026-12-23')[0].destaque).toBe('vencida')
    expect(alertas('2026-12-23')[0]).toMatchObject({ titulo: expect.stringContaining('vencida há 3 dias'), grave: true })
    // por padrão a obra mostra todas as contas ao engenheiro: ele recebe o alerta e a notificação
    expect(alertasDoUsuario(lancada.base, usuarioEng, perfilEng, '2026-12-23').some((a) => a.id.startsWith('conta-a-pagar-'))).toBe(true)
    expect(avisosDeOrcamento(lancada.base, admin, '2026-12-23').some((a) => a.titulo === 'Conta vencida')).toBe(true)
    expect(avisosDeOrcamento(lancada.base, eng, '2026-12-23').some((a) => a.titulo === 'Conta vencida')).toBe(true)
    // com 'só as que ele lançou', a conta do administrador não chega ao engenheiro
    const restrita = definirVisaoDasContas(lancada.base, admin, 'obra-1', 'lancadas')
    if (!restrita.ok) throw new Error(restrita.erro)
    expect(alertasDoUsuario(restrita.base, usuarioEng, perfilEng, '2026-12-23').some((a) => a.id.startsWith('conta-a-pagar-'))).toBe(false)
    expect(avisosDeOrcamento(restrita.base, eng, '2026-12-23').some((a) => a.titulo.startsWith('Conta'))).toBe(false)
    const paga = darBaixa(lancada.base, admin, lancada.id!, { data: '2026-12-21', valor: 1500, anexos: [arquivo] }, relogio)
    if (!paga.ok) throw new Error(paga.erro)
    expect(alertasDoUsuario(paga.base, usuarioAdmin, perfilAdmin, '2026-12-23').some((a) => a.id.startsWith('conta-a-pagar-'))).toBe(false)
  })

  it('destaque da conta: vermelho se venceu, amarelo até 5 dias (inclusive hoje), nada se está longe', () => {
    expect(destaqueDaConta(-1)).toBe('vencida')
    expect(destaqueDaConta(-30)).toBe('vencida')
    expect(destaqueDaConta(0)).toBe('proxima')
    expect(destaqueDaConta(5)).toBe('proxima')
    expect(destaqueDaConta(6)).toBeNull()
  })

  it('categoria com despesa não se exclui, e o grupo em uso não muda para empresa', () => {
    const { base, admin, eng } = cenario()
    const a = salvarDespesa(base, eng, 'obra-1', null, { ...entrada, ...pago }, relogio)
    if (!a.ok) throw new Error(a.erro)
    expect(excluirCategoria(a.base, admin, 'c1').ok).toBe(false)
    expect(salvarGrupo(a.base, admin, { id: 'g1', nome: 'Terreno', uso: 'empresa' }, relogio.novoId).ok).toBe(false)
    expect(salvarGrupo(a.base, admin, { id: 'g1', nome: 'Terreno', uso: 'ambos' }, relogio.novoId).ok).toBe(true)
  })
})

describe('contas a pagar lançadas pelo engenheiro', () => {
  const conta = { ...entrada, aPagar: true, vencimento: '2026-12-20', descricao: 'conta de água', anexos: [arquivo] }

  it('o engenheiro lança a conta da obra com valor, vencimento e o arquivo; sem o arquivo é recusada', () => {
    const { base, eng } = cenario()
    const lancada = salvarDespesa(base, eng, 'obra-1', null, conta, relogio)
    if (!lancada.ok) throw new Error(lancada.erro)
    expect(lancada.base.despesas[0]).toMatchObject({ situacao: 'a_pagar', vencimento: '2026-12-20', criadoPorId: 'eng' })
    expect(lancada.base.despesas[0].anexos).toHaveLength(1)
    const sem = salvarDespesa(base, eng, 'obra-1', null, { ...conta, anexos: [] }, relogio)
    expect(sem.ok).toBe(false)
    expect(!sem.ok && sem.erros?.anexos).toBeTruthy()
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...conta, vencimento: '' }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...conta, valor: 0 }, relogio).ok).toBe(false)
  })

  it('baixa, correção e exclusão continuam só do administrador; a conta da empresa também', () => {
    const { base, admin, eng } = cenario()
    const lancada = salvarDespesa(base, eng, 'obra-1', null, conta, relogio)
    if (!lancada.ok) throw new Error(lancada.erro)
    const id = lancada.id!
    expect(darBaixa(lancada.base, eng, id, { data: '2026-12-18', valor: 1500 }, relogio).ok).toBe(false)
    expect(salvarDespesa(lancada.base, eng, 'obra-1', id, { ...conta, valor: 1 }, relogio).ok).toBe(false)
    expect(excluirDespesa(lancada.base, eng, id).ok).toBe(false)
    expect(darBaixa(lancada.base, admin, id, { data: '2026-12-18', valor: 1500 }, relogio).ok).toBe(true)
    expect(salvarDespesa(base, eng, null, null, { ...conta, categoriaId: 'c2' }, relogio).ok).toBe(false)
  })

  it('desfazer a baixa devolve a conta a pagar com o valor combinado; só o administrador', () => {
    const { base, admin, eng } = cenario()
    const lancada = salvarDespesa(base, eng, 'obra-1', null, conta, relogio)
    if (!lancada.ok) throw new Error(lancada.erro)
    const id = lancada.id!
    const original = lancada.base.despesas.find((d) => d.id === id)!
    expect(desfazerBaixa(lancada.base, admin, id).ok).toBe(false)
    const paga = darBaixa(lancada.base, admin, id, { data: '2026-12-18', valor: 1600, anexos: [arquivo] }, relogio)
    if (!paga.ok) throw new Error(paga.erro)
    expect(desfazerBaixa(paga.base, eng, id).ok).toBe(false)
    const aberta = desfazerBaixa(paga.base, admin, id)
    if (!aberta.ok) throw new Error(aberta.erro)
    const volta = aberta.base.despesas.find((d) => d.id === id)!
    expect(volta).toMatchObject({ situacao: 'a_pagar', valor: original.valor, data: original.vencimento, vencimento: original.vencimento })
    expect(volta.valorOriginal).toBeUndefined()
    expect(volta.anexos).toHaveLength(paga.base.despesas.find((d) => d.id === id)!.anexos.length)
  })

  it('desfazer o reembolso volta a dever ao engenheiro', () => {
    const { base, admin, eng } = cenario()
    const lancada = salvarDespesa(base, eng, 'obra-1', null, { ...entrada, pagoPorEngenheiro: true, anexos: [arquivo] }, relogio)
    if (!lancada.ok) throw new Error(lancada.erro)
    const id = lancada.id!
    expect(desfazerReembolso(lancada.base, admin, id).ok).toBe(false)
    const feito = reembolsar(lancada.base, admin, id, { data: '2026-12-20' }, relogio)
    if (!feito.ok) throw new Error(feito.erro)
    expect(desfazerReembolso(feito.base, eng, id).ok).toBe(false)
    const desfeito = desfazerReembolso(feito.base, admin, id)
    if (!desfeito.ok) throw new Error(desfeito.erro)
    expect(desfeito.base.despesas.find((d) => d.id === id)!.reembolso).toEqual({ situacao: 'a_reembolsar' })
    expect(reembolsosPendentes(desfeito.base, admin)).toHaveLength(1)
  })

  it('a opção da obra: o administrador escolhe, e o engenheiro vê todas ou só as que lançou', () => {
    const { base, admin, eng } = cenario()
    expect(visaoDasContas(base, 'obra-1')).toBe('todas')
    expect(definirVisaoDasContas(base, eng, 'obra-1', 'lancadas').ok).toBe(false)
    expect(definirVisaoDasContas(base, admin, 'obra-1', 'nenhuma' as never).ok).toBe(false)
    expect(definirVisaoDasContas(base, admin, 'obra-x', 'lancadas').ok).toBe(false)
    const doAdmin = salvarDespesa(base, admin, 'obra-1', null, { ...conta, descricao: 'do administrador' }, relogio)
    if (!doAdmin.ok) throw new Error(doAdmin.erro)
    const doEng = salvarDespesa(doAdmin.base, eng, 'obra-1', null, { ...conta, descricao: 'do engenheiro' }, relogio)
    if (!doEng.ok) throw new Error(doEng.erro)
    const [daqui, dele] = doEng.base.despesas
    expect(podeVerContaAPagar(doEng.base, eng, daqui)).toBe(true)
    expect(contasAPagar(doEng.base, eng, '2026-12-15')).toHaveLength(2)
    const restrita = definirVisaoDasContas(doEng.base, admin, 'obra-1', 'lancadas')
    if (!restrita.ok) throw new Error(restrita.erro)
    expect(visaoDasContas(restrita.base, 'obra-1')).toBe('lancadas')
    expect(podeVerContaAPagar(restrita.base, eng, daqui)).toBe(false)
    expect(podeVerContaAPagar(restrita.base, eng, dele)).toBe(true)
    expect(contasAPagar(restrita.base, eng, '2026-12-15').map((c) => c.despesa.id)).toEqual([dele.id])
    expect(contasAPagar(restrita.base, admin, '2026-12-15')).toHaveLength(2)
  })
})

describe('despesa paga pelo engenheiro, limite e reembolso', () => {
  const comLimite = (limite: number) => {
    const { base, admin, eng } = cenario()
    const r = definirLimiteMensal(base, admin, 'obra-1', limite)
    if (!r.ok) throw new Error(r.erro)
    return { base: r.base, admin, eng }
  }
  const paga = { ...entrada, ...pago, valor: 100, data: '2026-12-05' }

  it('o engenheiro não lança despesa paga pela empresa: só a pagar ou paga por ele, e a por ele pede quem recebeu', () => {
    const { base, eng } = comLimite(500)
    const sem = salvarDespesa(base, eng, 'obra-1', null, { ...entrada, anexos: [arquivo] }, relogio)
    expect(sem.ok).toBe(false)
    expect(!sem.ok && sem.erros?.tipo).toBeTruthy()
    // sem nota nem recibo vale, desde que diga quem recebeu; sem dizer quem recebeu, não
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...paga, anexos: [] }, relogio).ok).toBe(true)
    const semQuem = salvarDespesa(base, eng, 'obra-1', null, { ...paga, anexos: [], recebedor: '  ' }, relogio)
    expect(!semQuem.ok && semQuem.erros?.recebedor).toBeTruthy()
    // a conta a pagar continua pedindo o arquivo
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...entrada, aPagar: true, vencimento: '2026-12-20', anexos: [] }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, eng, null, null, { ...paga, categoriaId: 'c2' }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...paga, aPagar: true, vencimento: '2026-12-20' }, relogio).ok).toBe(false)
  })

  it('nasce a reembolsar, em nome do engenheiro, e conta no limite do mês', () => {
    const { base, admin, eng } = comLimite(250)
    expect(limiteMensalDoEngenheiro(base, 'obra-1')).toBe(250)
    const a = salvarDespesa(base, eng, 'obra-1', null, paga, relogio)
    if (!a.ok) throw new Error(a.erro)
    expect(a.base.despesas[0]).toMatchObject({ pagoPorEngenheiro: { id: eng }, reembolso: { situacao: 'a_reembolsar' }, data: '2026-12-05' })
    expect(a.base.despesas[0].situacao).toBeUndefined()
    expect(usadoNoMes(a.base, 'obra-1', eng, '2026-12')).toBe(100)
    const b = salvarDespesa(a.base, eng, 'obra-1', null, { ...paga, valor: 150 }, relogio)
    expect(b.ok).toBe(true)
    const c = salvarDespesa(b.ok ? b.base : a.base, eng, 'obra-1', null, { ...paga, valor: 1 }, relogio)
    expect(c.ok).toBe(false)
    expect(!c.ok && c.erros?.valor).toContain('limite')
    // outro mês tem o limite inteiro de novo
    expect(salvarDespesa(b.ok ? b.base : a.base, eng, 'obra-1', null, { ...paga, valor: 250, data: '2027-01-05' }, relogio).ok).toBe(true)
    // o administrador não tem limite e pode lançar em nome do engenheiro; isso não gasta o limite dele
    const doAdmin = salvarDespesa(a.base, admin, 'obra-1', null, { ...entrada, pagoPorEngenheiro: true, pagadorId: eng, valor: 900, data: '2026-12-06' }, relogio)
    expect(doAdmin.ok).toBe(true)
    if (doAdmin.ok) expect(usadoNoMes(doAdmin.base, 'obra-1', eng, '2026-12')).toBe(100)
    expect(salvarDespesa(a.base, admin, 'obra-1', null, { ...entrada, pagoPorEngenheiro: true, valor: 9 }, relogio).ok).toBe(false)
  })

  it('sem limite definido, vale zero; só o administrador define', () => {
    const { base, admin, eng } = cenario()
    const zerada = { ...base, obras: base.obras.map((o) => ({ ...o, limiteMensalEngenheiro: undefined })) }
    expect(limiteMensalDoEngenheiro(zerada, 'obra-1')).toBe(0)
    expect(salvarDespesa(zerada, eng, 'obra-1', null, paga, relogio).ok).toBe(false)
    expect(definirLimiteMensal(base, eng, 'obra-1', 10).ok).toBe(false)
    expect(definirLimiteMensal(base, admin, 'obra-1', -1).ok).toBe(false)
    expect(definirLimiteMensal(base, admin, 'obra-x', 1).ok).toBe(false)
  })

  it('o administrador recebe o alerta do reembolso e dá a baixa; o engenheiro não dá a baixa', () => {
    const { base, admin, eng } = comLimite(500)
    const a = salvarDespesa(base, eng, 'obra-1', null, paga, relogio)
    if (!a.ok) throw new Error(a.erro)
    const id = a.id!
    expect(reembolsosPendentes(a.base, admin)).toHaveLength(1)
    expect(reembolsosPendentes(a.base, eng)).toHaveLength(0)
    // sem arquivo, o administrador também recebe o alerta de despesa sem comprovante
    const semArquivo = salvarDespesa(base, eng, 'obra-1', null, { ...paga, anexos: [] }, relogio)
    if (!semArquivo.ok) throw new Error(semArquivo.erro)
    expect(despesasSemComprovante(semArquivo.base, admin)).toHaveLength(1)
    const usuarioAdmin = base.usuarios.find((u) => u.id === admin)!
    const perfilAdmin = base.perfis.find((x) => x.id === usuarioAdmin.perfilId)!
    expect(alertasDoUsuario(a.base, usuarioAdmin, perfilAdmin, '2026-12-10').some((x) => x.id === `reembolso-${id}`)).toBe(true)
    expect(avisosDeOrcamento(a.base, admin, '2026-12-10').some((x) => x.titulo === 'Reembolso a fazer')).toBe(true)
    expect(reembolsar(a.base, eng, id, { data: '2026-12-12' }, relogio).ok).toBe(false)
    expect(reembolsar(a.base, admin, id, { data: '' }, relogio).ok).toBe(false)
    const feito = reembolsar(a.base, admin, id, { data: '2026-12-12', anexos: [arquivo] }, relogio)
    if (!feito.ok) throw new Error(feito.erro)
    expect(feito.base.despesas[0].reembolso).toMatchObject({ situacao: 'reembolsada', data: '2026-12-12' })
    expect(feito.base.despesas[0].valor).toBe(100)
    expect(reembolsosPendentes(feito.base, admin)).toHaveLength(0)
    expect(alertasDoUsuario(feito.base, usuarioAdmin, perfilAdmin, '2026-12-10').some((x) => x.id === `reembolso-${id}`)).toBe(false)
    expect(reembolsar(feito.base, admin, id, { data: '2026-12-13' }, relogio).ok).toBe(false)
  })
})
