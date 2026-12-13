import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { alertasDoUsuario } from '@/domain/alertas'
import { excluirCategoria, salvarGrupo } from '@/domain/categoriasDespesa'
import {
  anexarADespesa, despesasDaObra, despesasSemComprovante, dispensarComprovante, excluirDespesa, filtrarDespesas, mesesComDespesa, nomeDoMes, removerAnexoDaDespesa, salvarDespesa, somarMeses, ultimaDaCategoria, despesaDoMesNaCategoria,
} from '@/domain/despesas'
import type { ArquivoRevisao, BaseDados, Relogio } from '@/domain/tipos'

let n = 0
const relogio: Relogio = { agora: () => '2026-12-12T10:00:00.000Z', novoId: () => `id-${++n}` } as Relogio
const arquivo: ArquivoRevisao = { nomeArquivo: 'nota.pdf', mime: 'application/pdf', tamanho: 10, uri: 'file:///nota.pdf' } as ArquivoRevisao

function cenario() {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios.find((u) => u.administradorGeral)!
  const perfil = inicial.perfis.find((x) => x.codigo === 'engenheiro')!
  const eng = { ...admin, id: 'eng', administradorGeral: false, perfilId: perfil.id, obraIds: ['obra-1'] }
  const base: BaseDados = {
    ...inicial, usuarios: [...inicial.usuarios, eng],
    obras: [...inicial.obras, { ...inicial.obras[0], id: 'obra-1', nome: 'Obra 1' }],
    gruposDespesa: [{ id: 'g1', nome: 'Terreno', uso: 'obra' }, { id: 'g2', nome: 'Empresa', uso: 'empresa' }],
    categoriasDespesa: [{ id: 'c1', grupoId: 'g1', nome: 'ITBI' }, { id: 'c2', grupoId: 'g2', nome: 'Contabilidade' }],
  }
  return { base, admin: admin.id, eng: 'eng' }
}
const entrada = { categoriaId: 'c1', descricao: 'ITBI do lote', valor: 1500, data: '2026-01-10', recebedor: 'Prefeitura', etapaId: null, observacao: '' }

describe('despesas da obra', () => {
  it('o engenheiro lança com categoria; categoria de empresa ou inexistente é recusada; valor e data obrigatórios', () => {
    const { base, eng } = cenario()
    expect(salvarDespesa(base, eng, 'obra-1', null, entrada, relogio).ok).toBe(true)
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...entrada, categoriaId: '' }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...entrada, categoriaId: 'c2' }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...entrada, valor: 0 }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...entrada, data: '' }, relogio).ok).toBe(false)
    expect(salvarDespesa(base, eng, 'obra-1', null, { ...entrada, mesReferencia: '2026-13' }, relogio).ok).toBe(false)
  })

  it('só o administrador corrige, exclui, remove anexo e dispensa; o engenheiro acrescenta anexo', () => {
    const { base, admin, eng } = cenario()
    const lancada = salvarDespesa(base, eng, 'obra-1', null, { ...entrada, anexos: [arquivo] }, relogio)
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
    const lancada = salvarDespesa(base, eng, 'obra-1', null, entrada, relogio)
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
    const { base, eng } = cenario()
    const a = salvarDespesa(base, eng, 'obra-1', null, { ...entrada, anexos: [arquivo] }, relogio)
    if (!a.ok) throw new Error(a.erro)
    const b = salvarDespesa(a.base, eng, 'obra-1', null, { ...entrada, descricao: 'Certidão', data: '2026-03-01', valor: 200 }, relogio)
    if (!b.ok) throw new Error(b.erro)
    const linhas = despesasDaObra(b.base, 'obra-1')
    const vazio = { comprovante: 'todos', busca: '', grupoId: '', categoriaId: '', etapaId: '', de: '', ate: '' } as const
    expect(linhas.map((l) => l.despesa.descricao)).toEqual(['ITBI · referência março de 2026 · Certidão', 'ITBI · referência janeiro de 2026 · ITBI do lote'])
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
    expect(filtrarDespesas(linhas, { ...vazio, mes: '2026-03' }).map((l) => l.despesa.descricao)).toEqual(['ITBI · referência março de 2026 · Certidão'])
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
    const a = salvarDespesa(base, eng, 'obra-1', null, { ...entrada, descricao: '', data: '2026-12-05', mesReferencia: '2026-11' }, relogio)
    if (!a.ok) throw new Error(a.erro)
    expect(a.base.despesas[0]).toMatchObject({ descricao: 'ITBI · referência novembro de 2026', mesReferencia: '2026-11', data: '2026-12-05' })
    const b = salvarDespesa(a.base, eng, 'obra-1', null, { ...entrada, descricao: '  contrato   12 ', data: '2027-01-05' }, relogio)
    if (!b.ok) throw new Error(b.erro)
    expect(b.base.despesas[1]).toMatchObject({ descricao: 'ITBI · referência janeiro de 2027 · contrato 12', mesReferencia: '2027-01' })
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

  it('categoria com despesa não se exclui, e o grupo em uso não muda para empresa', () => {
    const { base, admin, eng } = cenario()
    const a = salvarDespesa(base, eng, 'obra-1', null, entrada, relogio)
    if (!a.ok) throw new Error(a.erro)
    expect(excluirCategoria(a.base, admin, 'c1').ok).toBe(false)
    expect(salvarGrupo(a.base, admin, { id: 'g1', nome: 'Terreno', uso: 'empresa' }, relogio.novoId).ok).toBe(false)
    expect(salvarGrupo(a.base, admin, { id: 'g1', nome: 'Terreno', uso: 'ambos' }, relogio.novoId).ok).toBe(true)
  })
})
