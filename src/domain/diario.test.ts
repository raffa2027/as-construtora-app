import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { avisosPadrao, pendenciasDeVisita, planoDeAvisos, regrasDoUsuario, salvarAvisos } from '@/domain/avisos'
import { definirMetaDeVisitas, diasComVisita, salvarDiario, type EntradaDiario } from '@/domain/diario'
import { estruturaVazia } from '@/domain/estrutura'
import { relogioReal } from '@/domain/operacoes'
import type { BaseDados, Usuario } from '@/domain/tipos'

const relogio = relogioReal()
// 2026-12-04 é sexta-feira.
const SEXTA = '2026-12-04'
const SEMANA = '2026-11-30'

function cenario() {
  const inicial = criarBaseInicial()
  const admin = inicial.usuarios[0]!
  const engenheiro: Usuario = { ...admin, id: 'u-eng', nome: 'Engenheiro', perfilId: 'perfil-engenheiro', administradorGeral: false, obraIds: ['obra-1'], trocaSenhaObrigatoria: false }
  const base: BaseDados = {
    ...inicial,
    usuarios: [admin, engenheiro],
    obras: [{
      id: 'obra-1', nome: 'Obra', endereco: '', cidade: '', uf: '', status: 'EM EXECUÇÃO', inicio: null,
      previsaoTermino: null, dataRealTermino: null, dataFinalizacaoEmpreendimento: null, dataInicioVendas: null,
      areaTotal: null, capitalInvestido: null, engenheiroId: null, observacoes: '', dataPesosDefinidos: null, campos: [],
      estrutura: estruturaVazia(),
    }],
  }
  return { base, admin, engenheiro, perfil: base.perfis.find((item) => item.id === 'perfil-engenheiro')! }
}

function entrada(data: string, parcial: Partial<EntradaDiario> = {}): EntradaDiario {
  const foto = { id: 'f1', legenda: '', nomeArquivo: 'foto.jpg', mime: 'image/jpeg', tamanho: null, uri: 'guardado:foto.jpg', conteudoBase64: null }
  return { data, climaManha: 'SOL', climaTarde: 'CHUVA', equipe: [], etapaIds: [], atividades: 'Alvenaria', ocorrencias: '', fotos: [foto], ...parcial }
}

function gravar(base: BaseDados, autorId: string, data: string, hoje: string): BaseDados {
  const resultado = salvarDiario(base, autorId, 'obra-1', entrada(data), hoje, relogio)
  if (!resultado.ok) throw new Error(resultado.erro)
  return resultado.base
}

describe('diário de obra', () => {
  it('conta a visita do administrador só quando ele também vai à obra', () => {
    const { base, admin } = cenario()
    expect(gravar(base, admin.id, SEXTA, SEXTA).diarios[0]!.visita).toBe(false)
    const comVisitas = { ...base, usuarios: base.usuarios.map((item) => (item.id === admin.id ? { ...item, fazVisitas: true } : item)) }
    expect(gravar(comVisitas, admin.id, SEXTA, SEXTA).diarios[0]!.visita).toBe(true)
  })

  it('passa a contar ao salvar de novo depois de marcar, sem tirar a autoria do engenheiro', () => {
    const { base, admin, engenheiro } = cenario()
    const marcar = (dados: BaseDados) => ({ ...dados, usuarios: dados.usuarios.map((item) => (item.id === admin.id ? { ...item, fazVisitas: true } : item)) })
    const doAdmin = gravar(marcar(gravar(base, admin.id, SEXTA, SEXTA)), admin.id, SEXTA, SEXTA)
    expect(doAdmin.diarios[0]!.visita).toBe(true)
    const doEngenheiro = gravar(marcar(gravar(base, engenheiro.id, SEXTA, SEXTA)), admin.id, SEXTA, SEXTA)
    expect(doEngenheiro.diarios[0]!.autorId).toBe(engenheiro.id)
  })

  it('exige foto, clima e atividades', () => {
    const { base, engenheiro } = cenario()
    const resultado = salvarDiario(base, engenheiro.id, 'obra-1', entrada(SEXTA, { fotos: [], atividades: ' ', climaTarde: null }), SEXTA, relogio)
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(Object.keys(resultado.erros ?? {}).sort()).toEqual(['atividades', 'climaTarde', 'fotos'])
  })

  it('aceita hoje e ontem, marcando ontem como atrasado, e fecha no dia seguinte', () => {
    const { base, engenheiro } = cenario()
    const comOntem = gravar(base, engenheiro.id, '2026-12-03', SEXTA)
    expect(comOntem.diarios[0]?.comAtraso).toBe(true)
    expect(salvarDiario(base, engenheiro.id, 'obra-1', entrada('2026-12-02'), SEXTA, relogio).ok).toBe(false)
    expect(salvarDiario(comOntem, engenheiro.id, 'obra-1', entrada('2026-12-03'), '2026-12-05', relogio).ok).toBe(false)
    expect(gravar(comOntem, engenheiro.id, '2026-12-03', SEXTA).diarios).toHaveLength(1)
  })

  it('só o diário do engenheiro conta como visita', () => {
    const { base, admin, engenheiro } = cenario()
    const doAdmin = gravar(base, admin.id, SEXTA, SEXTA)
    expect(diasComVisita(doAdmin, 'obra-1', SEMANA)).toEqual([])
    const assumido = gravar(doAdmin, engenheiro.id, SEXTA, SEXTA)
    expect(diasComVisita(assumido, 'obra-1', SEMANA)).toEqual([SEXTA])
    expect(diasComVisita(gravar(assumido, admin.id, SEXTA, SEXTA), 'obra-1', SEMANA)).toEqual([SEXTA])
  })

  it('a meta é por obra e só o administrador muda', () => {
    const { base, admin, engenheiro } = cenario()
    expect(definirMetaDeVisitas(base, engenheiro.id, 'obra-1', 3).ok).toBe(false)
    expect(definirMetaDeVisitas(base, admin.id, 'obra-1', 8).ok).toBe(false)
    expect(definirMetaDeVisitas(base, admin.id, 'obra-1', 3).ok).toBe(true)
  })
})

describe('avisos de visita', () => {
  it('cobra as visitas que faltam e para quando a meta é cumprida', () => {
    const { base, engenheiro, perfil } = cenario()
    expect(pendenciasDeVisita(base, engenheiro, perfil, '2026-12-01')).toEqual([])
    expect(pendenciasDeVisita(base, engenheiro, perfil, '2026-12-02').map((item) => item.chave)).toEqual(['nenhumaVisita'])
    const uma = gravar(base, engenheiro.id, '2026-12-02', '2026-12-02')
    expect(pendenciasDeVisita(uma, engenheiro, perfil, SEXTA).map((item) => item.chave)).toEqual(['faltamVisitas'])
    expect(pendenciasDeVisita(uma, engenheiro, perfil, '2026-12-07').map((item) => item.chave)).toEqual(['abaixoDaMeta'])
    const duas = gravar(uma, engenheiro.id, SEXTA, SEXTA)
    expect(pendenciasDeVisita(duas, engenheiro, perfil, SEXTA)).toEqual([])
    const nestaSemana = planoDeAvisos(duas, engenheiro, perfil, SEXTA, '07:00').filter((item) => item.data <= '2026-12-07')
    expect(nestaSemana).toEqual([])
  })

  it('o engenheiro muda só o próprio horário', () => {
    const { base, admin, engenheiro } = cenario()
    const regras = avisosPadrao().regras
    const resultado = salvarAvisos(base, engenheiro.id, { ...regras, faltamVisitas: { ligado: false, dia: 2, hora: '09:30' } })
    if (!resultado.ok) throw new Error(resultado.erro)
    expect(regrasDoUsuario(resultado.base, engenheiro.id).faltamVisitas).toEqual({ ligado: true, dia: 5, hora: '09:30' })
    expect(regrasDoUsuario(resultado.base, admin.id).faltamVisitas.hora).toBe('08:00')
    expect(salvarAvisos(base, admin.id, { ...regras, avanco: { ligado: true, dia: 5, hora: '25:00' } }).ok).toBe(false)
  })
})
