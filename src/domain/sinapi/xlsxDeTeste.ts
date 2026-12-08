import { strToU8, zipSync } from 'fflate'

/** Monta um arquivo .xlsx pequeno, só para os testes. Célula: texto, número, nulo (vazia) ou fórmula com valor guardado. */
export type CelulaDeTeste = string | number | null | { formula: string; valor: number }

function letras(indice: number): string {
  let n = indice + 1
  let texto = ''
  while (n > 0) {
    const resto = (n - 1) % 26
    texto = String.fromCharCode(65 + resto) + texto
    n = Math.floor((n - 1) / 26)
  }
  return texto
}

function escapar(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function xmlDaAba(linhas: CelulaDeTeste[][]): string {
  const corpo = linhas.map((linha, i) => {
    const celulas = linha.map((celula, j) => {
      const ref = `${letras(j)}${i + 1}`
      if (celula === null) return `<c r="${ref}"/>`
      if (typeof celula === 'number') return `<c r="${ref}"><v>${celula}</v></c>`
      if (typeof celula === 'string') return `<c r="${ref}" t="inlineStr"><is><t>${escapar(celula)}</t></is></c>`
      return `<c r="${ref}"><f>${escapar(celula.formula)}</f><v>${celula.valor}</v></c>`
    }).join('')
    return `<row r="${i + 1}">${celulas}</row>`
  }).join('')
  return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${corpo}</sheetData></worksheet>`
}

export function montarXlsx(abas: Record<string, CelulaDeTeste[][]>): Uint8Array {
  const nomes = Object.keys(abas)
  const arquivos: Record<string, Uint8Array> = {
    'xl/workbook.xml': strToU8(`<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nomes.map((nome, i) => `<sheet name="${escapar(nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${nomes.map((_, i) => `<Relationship Id="rId${i + 1}" Type="x" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`),
  }
  nomes.forEach((nome, i) => { arquivos[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(xmlDaAba(abas[nome])) })
  return zipSync(arquivos)
}
