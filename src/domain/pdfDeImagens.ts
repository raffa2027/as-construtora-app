/**
 * Monta um PDF A4 a partir de uma foto JPEG de cada página. Serve ao app instalado no iPhone,
 * onde o navegador não deixa imprimir: o arquivo é feito aqui e mandado para o Compartilhar.
 */
export const A4 = { largura: 595.28, altura: 841.89 }

export type PaginaEmImagem = { jpeg: Uint8Array; largura: number; altura: number }

/** Divide a altura do documento em páginas, cortando no fim de uma linha e não no meio dela. */
export function cortesDePagina(limites: number[], total: number, porPagina: number): [number, number][] {
  const cortes: [number, number][] = []
  let inicio = 0
  while (total - inicio > porPagina) {
    const maximo = inicio + porPagina
    // Só aceita um limite que aproveite ao menos metade da folha; senão corta no tamanho.
    const fim = Math.max(0, ...limites.filter((item) => item > inicio + porPagina / 2 && item <= maximo)) || maximo
    cortes.push([inicio, fim])
    inicio = fim
  }
  if (total > inicio || cortes.length === 0) cortes.push([inicio, total])
  return cortes
}

export function montarPdf(paginas: PaginaEmImagem[], margem: number): Uint8Array {
  const partes: Uint8Array[] = []
  const posicoes: number[] = []
  let tamanho = 0
  const texto = (valor: string) => Uint8Array.from(valor, (letra) => letra.charCodeAt(0) & 255)
  const juntar = (parte: Uint8Array) => { partes.push(parte); tamanho += parte.length }
  const objeto = (numero: number, corpo: string, dados?: Uint8Array) => {
    posicoes[numero] = tamanho
    juntar(texto(`${numero} 0 obj\n${corpo}\n`))
    if (dados) {
      juntar(texto('stream\n'))
      juntar(dados)
      juntar(texto('\nendstream\n'))
    }
    juntar(texto('endobj\n'))
  }
  juntar(texto('%PDF-1.4\n'))
  objeto(1, '<< /Type /Catalog /Pages 2 0 R >>')
  objeto(2, `<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`)
  paginas.forEach((pagina, i) => {
    const numero = 3 + i * 3
    const largura = A4.largura - margem * 2
    const altura = largura * (pagina.altura / pagina.largura)
    const desenho = texto(`q ${largura.toFixed(2)} 0 0 ${altura.toFixed(2)} ${margem.toFixed(2)} ${(A4.altura - margem - altura).toFixed(2)} cm /Foto Do Q`)
    objeto(numero, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.largura} ${A4.altura}] /Resources << /XObject << /Foto ${numero + 2} 0 R >> >> /Contents ${numero + 1} 0 R >>`)
    objeto(numero + 1, `<< /Length ${desenho.length} >>`, desenho)
    objeto(numero + 2, `<< /Type /XObject /Subtype /Image /Width ${pagina.largura} /Height ${pagina.altura} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pagina.jpeg.length} >>`, pagina.jpeg)
  })
  const inicioDaTabela = tamanho
  const total = 3 + paginas.length * 3
  juntar(texto(`xref\n0 ${total}\n0000000000 65535 f \n${posicoes.slice(1).map((posicao) => `${String(posicao).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${inicioDaTabela}\n%%EOF`))
  const arquivo = new Uint8Array(tamanho)
  let onde = 0
  for (const parte of partes) { arquivo.set(parte, onde); onde += parte.length }
  return arquivo
}
