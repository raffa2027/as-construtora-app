import { describe, expect, it } from 'vitest'
import { criarBaseInicial } from '@/dados/seed'
import { atendimentoEmHtml, diarioEmHtml } from '@/domain/relatorioDiario'
import type { BaseDados, DiarioDeObra, FotoDiario } from '@/domain/tipos'

const foto = (id: string, legenda: string): FotoDiario => ({ id, legenda, nomeArquivo: `${id}.jpg`, mime: 'image/jpeg', tamanho: 1, uri: '', conteudoBase64: null })

function cenario(): BaseDados {
  const inicial = criarBaseInicial()
  const diario: DiarioDeObra = {
    id: 'd1', obraId: 'o1', data: '2026-12-01', climaManha: 'SOL', climaTarde: 'CHUVA', equipe: [{ funcao: 'Pedreiro', quantidade: 3 }], etapaIds: [],
    atividades: 'Alvenaria do 2º pavimento', ocorrencias: 'Chuva à tarde', fotos: [foto('f1', 'Fachada'), foto('f2', '')], autorId: 'x', autorNome: 'Eng',
    visita: true, comAtraso: false, lancadoNoDia: '2026-12-01', criadoEm: '2026-12-01T10:00:00.000Z', atualizadoEm: '2026-12-01T10:00:00.000Z',
  }
  return {
    ...inicial,
    obras: [{ ...inicial.obras[0], id: 'o1', nome: 'Obra Um', status: 'OBRA CONCLUÍDA' }],
    diarios: [diario],
    atendimentosPosObra: [{ id: 'a1', obraId: 'o1', data: '2026-12-05', local: 'Apto <101>', pedido: 'Infiltração', feito: 'Refeito o reboco', quemFez: 'João', situacao: 'resolvido', fotos: [foto('f3', 'Depois')], autorId: 'x', autorNome: 'Eng', criadoEm: '2026-12-05T10:00:00.000Z' }],
  }
}

describe('PDF do diário e do atendimento', () => {
  it('o diário traz o dia, o texto e as fotos embutidas com legenda', () => {
    const html = diarioEmHtml(cenario(), 'o1', 'd1', ['data:image/jpeg;base64,AAA', null])!
    expect(html).toContain('Diário de obra')
    expect(html).toContain('01/12/2026')
    expect(html).toContain('Alvenaria do 2º pavimento')
    expect(html).toContain('Pedreiro 3')
    expect(html).toContain('src="data:image/jpeg;base64,AAA"')
    expect(html).toContain('Fachada')
    expect(html).toContain('Foto 2')
    expect(diarioEmHtml(cenario(), 'o1', 'nao-existe')).toBeNull()
  })

  it('o atendimento traz local (com texto protegido), situação, o que foi feito e a foto', () => {
    const html = atendimentoEmHtml(cenario(), 'o1', 'a1', ['data:image/jpeg;base64,BBB'])!
    expect(html).toContain('Apto &lt;101&gt;')
    expect(html).not.toContain('Apto <101>')
    expect(html).toContain('Resolvido')
    expect(html).toContain('Refeito o reboco')
    expect(html).toContain('data:image/jpeg;base64,BBB')
    expect(atendimentoEmHtml(cenario(), 'o1', 'x')).toBeNull()
  })
})
