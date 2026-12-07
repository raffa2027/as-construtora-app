import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { criarEtapasDoModelo, etapasDaObra } from '@/domain/etapas'
import { modeloOrdenado, modeloPadrao, moverEtapaDoModelo, removerEtapaDoModelo, restaurarModeloPadrao, salvarEtapaDoModelo } from '@/domain/modeloEtapas'
import { criarObrasDeTeste } from '@/domain/dadosDeTeste'
import { criarObra, relogioReal } from '@/domain/operacoes'
import { subetapasDaEtapa } from '@/domain/subetapas'

const relogio = relogioReal()

function entradaDeObra() {
  return {
    nome: 'Obra do modelo', endereco: '', cidade: '', uf: 'GO', status: 'EM EXECUÇÃO' as const, inicio: '', previsaoTermino: '', dataInicioVendas: '',
    areaTotal: '', capitalInvestido: '', engenheiroId: null, observacoes: '', campos: [],
    estrutura: { blocos: [], subsolos: '0', andares: '0', cobertura: false, andaresExtras: [] }, equipeIds: [],
  }
}

function inicio() {
  const base = criarBaseInicial()
  const admin = base.usuarios.find((item) => item.administradorGeral)!.id
  return { base, admin }
}

describe('modelo de etapas', () => {
  it('já vem com as dez etapas, sem peso e sem sub-etapas', () => {
    const modelo = modeloPadrao()
    expect(modelo).toHaveLength(10)
    expect(modelo.every((item) => item.peso === null && item.subetapas.length === 0)).toBe(true)
  })

  it('inclui etapa com sub-etapas e peso, e recusa sub-etapa repetida', () => {
    const { base, admin } = inicio()
    const repetida = salvarEtapaDoModelo(base, admin, null, { nome: 'Terraplenagem', peso: '4,50', subetapas: ['Limpeza', 'Corte', ' limpeza '] }, relogio)
    expect(repetida.ok).toBe(false)
    const certo = salvarEtapaDoModelo(base, admin, null, { nome: 'Terraplenagem', peso: '4,50', subetapas: ['Limpeza', 'Corte'] }, relogio)
    if (!certo.ok) throw new Error(certo.erro)
    expect(modeloOrdenado(certo.base).at(-1)).toMatchObject({ nome: 'Terraplenagem', peso: 4.5, subetapas: ['Limpeza', 'Corte'] })
  })

  it('não repete nome, tira, move e recoloca as etapas padrão', () => {
    const { base, admin } = inicio()
    expect(salvarEtapaDoModelo(base, admin, null, { nome: 'fundacao', peso: '', subetapas: [] }, relogio).ok).toBe(false)
    const movido = moverEtapaDoModelo(base, admin, modeloOrdenado(base)[1]!.id, -1)
    if (!movido.ok) throw new Error(movido.erro)
    expect(modeloOrdenado(movido.base)[0]!.nome).toBe('Fundação')
    const sem = removerEtapaDoModelo(base, admin, modeloOrdenado(base)[0]!.id)
    if (!sem.ok) throw new Error(sem.erro)
    expect(sem.base.modeloEtapas).toHaveLength(9)
    const volta = restaurarModeloPadrao(sem.base, admin)
    if (!volta.ok) throw new Error(volta.erro)
    expect(volta.base.modeloEtapas).toHaveLength(10)
  })

  it('só o administrador geral altera o modelo', () => {
    const { base } = inicio()
    expect(salvarEtapaDoModelo(base, 'ninguem', null, { nome: 'X', peso: '', subetapas: [] }, relogio).ok).toBe(false)
    expect(removerEtapaDoModelo(base, 'ninguem', base.modeloEtapas[0]!.id).ok).toBe(false)
  })

  it('criar etapas da obra usa o modelo da empresa, com peso e sub-etapas', () => {
    const { base, admin } = inicio()
    const comObra = criarObrasDeTeste({ ...base, modeloEtapas: [] }, admin, '2026-12-04', relogio)
    // Sem modelo, a obra usa as dez etapas fixas do app.
    if (!comObra.ok) throw new Error(comObra.erro)
    expect(etapasDaObra(comObra.base, comObra.base.obras[0]!.id)).toHaveLength(10)

    const editado = salvarEtapaDoModelo(base, admin, modeloOrdenado(base)[1]!.id, { nome: 'Fundação', peso: '10', subetapas: ['Tubulão', 'Armação'] }, relogio)
    if (!editado.ok) throw new Error(editado.erro)
    const reduzido = { ...editado.base, modeloEtapas: editado.base.modeloEtapas.slice(0, 2) }
    const criada = criarObra(reduzido, admin, entradaDeObra(), relogio)
    if (!criada.ok || !criada.id) throw new Error(criada.ok ? 'sem id' : criada.erro)
    const etapas = criarEtapasDoModelo(criada.base, admin, criada.id, relogio)
    if (!etapas.ok) throw new Error(etapas.erro)
    const lista = etapasDaObra(etapas.base, criada.id)
    expect(lista.map((item) => item.nome)).toEqual(['Serviços preliminares', 'Fundação'])
    expect(lista[1]!.peso).toBe(10)
    expect(subetapasDaEtapa(lista[1]!).map((sub) => sub.nome)).toEqual(['Tubulão', 'Armação'])
  })

  it('trava os pesos do modelo em 100%', () => {
    const { base, admin } = inicio()
    const [a, b] = modeloOrdenado(base)
    const primeiro = salvarEtapaDoModelo(base, admin, a!.id, { nome: a!.nome, peso: '60', subetapas: [] }, relogio)
    if (!primeiro.ok) throw new Error(primeiro.erro)
    const estourou = salvarEtapaDoModelo(primeiro.base, admin, b!.id, { nome: b!.nome, peso: '45', subetapas: [] }, relogio)
    expect(estourou.ok ? '' : estourou.erro).toContain('passam de 100%')
    const cabe = salvarEtapaDoModelo(primeiro.base, admin, b!.id, { nome: b!.nome, peso: '40', subetapas: [] }, relogio)
    expect(cabe.ok).toBe(true)
  })
})
