/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { conferirReferencia } from '@/domain/sinapi/conferencia'
import { ErroDeFormato, lerArquivoSinapi } from '@/domain/sinapi/importacao'
import { montarXlsx, type CelulaDeTeste } from '@/domain/sinapi/xlsxDeTeste'

const ligacao = (codigo: number): CelulaDeTeste => ({ formula: `HYPERLINK("#"&CELL("address",OFFSET(Analítico!$B$1,MATCH(${codigo},Analítico!$B:$B,0)-1,3)),${codigo})`, valor: 0 })

function abas(mudar?: (a: Record<string, CelulaDeTeste[][]>) => void) {
  const a: Record<string, CelulaDeTeste[][]> = {
    ICD: [
      ['SINAPI'],
      ['Mês de Referência:', '10/2026'],
      ['Classificação', 'Código do\nInsumo', 'Descrição do Insumo', 'Unidade', 'Origem de\nPreço', 'AC', 'GO'],
      ['MATERIAL', '00000001', 'CIMENTO', 'KG', 'C', 1, 0.5],
      ['MAO DE OBRA', '2', 'PEDREIRO', 'H', 'C', 30, 20],
      ['EQUIPAMENTO (AQUISIÇÃO)', '3', 'BETONEIRA', 'H', 'C', 4, 3],
      ['MATERIAL', '4', 'TIJOLO RARO', 'UN', 'C', 9, null],
    ],
    CCD: [
      ['SINAPI'],
      ['Mês de Referência:', '10/2026'],
      [null, null, null, null, 'AC', null, 'GO', null],
      ['Grupo', 'Código da\nComposição', 'Descrição', 'Unidade', 'Custo (R$)', '%AS', 'Custo (R$)', '%AS'],
      ['Alvenaria', ligacao(100), 'ALVENARIA X', 'M2', 200, 0, 110, 0],
      ['Alvenaria', ligacao(200), 'ARGAMASSA Y', 'M3', 20, 0, 8, 0],
      ['Alvenaria', ligacao(300), 'COM TIJOLO RARO', 'M2', 50, 0, 0, 0],
    ],
    Analítico: [
      ['SINAPI'],
      ['Grupo', 'Código da\nComposição', 'Tipo Item', 'Código do\nItem', 'Descrição', 'Unidade', 'Coeficiente', 'Situação'],
      ['Alvenaria', 100, null, null, 'ALVENARIA X', 'M2', null, 'COM CUSTO'],
      ['Alvenaria', 100, 'INSUMO', 1, 'CIMENTO', 'KG', 10, 'COM PREÇO'],
      ['Alvenaria', 100, 'INSUMO', 2, 'PEDREIRO', 'H', 2, 'COM PREÇO'],
      ['Alvenaria', 100, 'COMPOSICAO', 200, 'ARGAMASSA Y', 'M3', 0.5, 'COM CUSTO'],
      ['Alvenaria', 200, null, null, 'ARGAMASSA Y', 'M3', null, 'COM CUSTO'],
      ['Alvenaria', 200, 'INSUMO', 1, 'CIMENTO', 'KG', 4, 'COM PREÇO'],
      ['Alvenaria', 200, 'INSUMO', 3, 'BETONEIRA', 'H', 1, 'COM PREÇO'],
      ['Alvenaria', 300, null, null, 'COM TIJOLO RARO', 'M2', null, 'SEM CUSTO'],
      ['Alvenaria', 300, 'INSUMO', 4, 'TIJOLO RARO', 'UN', 30, 'COM PREÇO'],
    ],
  }
  mudar?.(a)
  return montarXlsx(a)
}

describe('importação da SINAPI', () => {
  it('lê o mês, os insumos e as composições de Goiás', () => {
    const referencia = lerArquivoSinapi(abas())
    expect(referencia.mes).toBe('2026-10')
    expect(referencia.uf).toBe('GO')
    expect(referencia.itens.filter((item) => item.tipo === 'insumo')).toHaveLength(4)
    expect(referencia.itens.filter((item) => item.tipo === 'composicao')).toHaveLength(3)
    const cimento = referencia.itens.find((item) => item.tipo === 'insumo' && item.codigo === '1')
    expect(cimento).toMatchObject({ descricao: 'CIMENTO', unidade: 'KG', preco: 0.5, material: 0.5, maoDeObra: 0 })
  })

  it('deixa o insumo sem preço em Goiás com preço nulo', () => {
    const raro = lerArquivoSinapi(abas()).itens.find((item) => item.tipo === 'insumo' && item.codigo === '4')
    expect(raro?.preco).toBeNull()
  })

  it('separa material, mão de obra e equipamento da composição, abrindo as composições de dentro', () => {
    const alvenaria = lerArquivoSinapi(abas()).itens.find((item) => item.tipo === 'composicao' && item.codigo === '100')!
    // 10 de cimento (5) + 0,5 de argamassa (2 de cimento = 1 de material, 3 de betoneira = 1,5 de equipamento); pedreiro 2 × 20 = 40
    expect(alvenaria.material).toBeCloseTo(5 + 0.5 * 2, 6)
    expect(alvenaria.maoDeObra).toBeCloseTo(40, 6)
    expect(alvenaria.equipamento).toBeCloseTo(0.5 * 3, 6)
    expect(alvenaria.preco).toBe(110)
    expect(alvenaria.itensSemPreco).toBe(0)
  })

  it('pega o código da composição na fórmula do link', () => {
    const codigos = lerArquivoSinapi(abas()).itens.filter((item) => item.tipo === 'composicao').map((item) => item.codigo)
    expect(codigos).toEqual(['100', '200', '300'])
  })

  it('conta os itens sem preço e deixa o custo oficial nulo quando a Caixa não divulgou', () => {
    const rara = lerArquivoSinapi(abas()).itens.find((item) => item.tipo === 'composicao' && item.codigo === '300')!
    expect(rara.itensSemPreco).toBe(1)
    expect(rara.preco).toBeNull()
  })

  it('recusa o arquivo quando falta a coluna de Goiás', () => {
    const arquivo = abas((a) => { a.ICD[2][6] = 'MG' })
    expect(() => lerArquivoSinapi(arquivo)).toThrow(/coluna de preços de GO/)
  })

  it('recusa o arquivo quando uma aba não existe', () => {
    const arquivo = abas((a) => { delete a['Analítico'] })
    expect(() => lerArquivoSinapi(arquivo)).toThrow(/aba "Analítico"/)
  })

  it('recusa abas de meses diferentes', () => {
    const arquivo = abas((a) => { a.CCD[1][1] = '09/2026' })
    expect(() => lerArquivoSinapi(arquivo)).toThrow(ErroDeFormato)
  })

  it('recusa um arquivo que não é planilha', () => {
    expect(() => lerArquivoSinapi(new TextEncoder().encode('isto não é uma planilha'))).toThrow(/Não consegui abrir/)
  })
})

// Conferência com o arquivo de verdade, só quando o caminho for informado: SINAPI_ARQUIVO=/caminho/SINAPI_Referência_2026_10.xlsx npx vitest run
const arquivoReal = process.env.SINAPI_ARQUIVO
describe.skipIf(!arquivoReal || !existsSync(arquivoReal))('arquivo real da SINAPI', () => {
  it('bate com o custo oficial e com o teste feito à mão', () => {
    const referencia = lerArquivoSinapi(new Uint8Array(readFileSync(arquivoReal!)))
    expect(referencia.mes).toMatch(/^\d{4}-\d{2}$/)
    const composicoes = referencia.itens.filter((item) => item.tipo === 'composicao')
    const insumos = referencia.itens.filter((item) => item.tipo === 'insumo')
    expect(insumos.length).toBeGreaterThan(4000)
    expect(composicoes.length).toBeGreaterThan(9000)
    const alvenaria = composicoes.find((item) => item.codigo === '103330')!
    expect(alvenaria.preco).toBeCloseTo(111.51, 2)
    expect(alvenaria.material).toBeCloseTo(56.44, 1)
    expect(alvenaria.maoDeObra).toBeCloseTo(54.15, 1)
    const conferencia = conferirReferencia(referencia, null)
    console.log('divergentes', conferencia.divergentes, conferencia.divergentesAmostra.slice(0, 3), conferencia.avisos)
    console.log('mês', referencia.mes, 'insumos', insumos.length, 'com preço', insumos.filter((i) => i.preco !== null).length, 'composições', composicoes.length, 'com preço', composicoes.filter((i) => i.preco !== null).length)
  }, 120000)
})
