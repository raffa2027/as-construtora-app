/**
 * Na impressão do navegador, o cabeçalho e o rodapé (endereço do site, título, data, número da página) só somem se a margem da página for zero.
 * Então a margem vira um espaço dentro do próprio documento, repetido no topo e no pé de cada página.
 */
export function molduraParaImpressaoWeb(html: string, margemMm = 20): string {
  const estilo = `table.moldura{width:100%;border-collapse:collapse;margin:0}table.moldura>thead>tr>td,table.moldura>tfoot>tr>td,table.moldura>tbody>tr>td{border:0;padding:0;text-align:left}.espaco{height:${margemMm}mm}table.moldura>thead>tr,table.moldura>tfoot>tr,table.moldura>tbody>tr{page-break-inside:auto}@page{size:A4;margin:0}body{margin:0;padding:0 ${margemMm}mm}`
  return html
    .replace('</style>', `${estilo}</style>`)
    .replace('<body>', '<body><table class="moldura"><thead><tr><td><div class="espaco"></div></td></tr></thead><tfoot><tr><td><div class="espaco"></div></td></tr></tfoot><tbody><tr><td>')
    .replace('</body>', '</td></tr></tbody></table></body>')
}

/**
 * O mesmo documento, para ser lido na tela antes de imprimir: uma barra no topo com os botões, que não sai no papel,
 * e a página centralizada na largura de uma folha A4.
 */
export function molduraParaPreviaWeb(html: string, margemMm = 20): string {
  const estilo = `.barra{position:sticky;top:0;display:flex;justify-content:center;gap:12px;padding:12px;background:#fff;border-bottom:1px solid #ccc}.barra button{font:600 15px system-ui,sans-serif;padding:10px 22px;border-radius:4px;border:1px solid #333;background:#fff;color:#222;cursor:pointer}.barra button#imprimir{background:#222;color:#fff}@media screen{html{background:#e9e9e9}body{background:#fff}table.moldura{max-width:210mm;margin:0 auto}}@media print{.barra{display:none}}`
  const barra = '<div class="barra"><button type="button" id="imprimir">Imprimir ou salvar em PDF</button><button type="button" id="fechar">Fechar</button></div>'
  return molduraParaImpressaoWeb(html, margemMm)
    .replace('</style>', `${estilo}</style>`)
    .replace('<body>', `<body>${barra}`)
}

/**
 * Mostra a prévia por cima da própria página, num quadro que ocupa a janela inteira. Em outra aba o navegador nem sempre
 * passa para ela, e a pessoa tinha que procurar e clicar. Só o quadro é impresso.
 */
export function mostrarPreviaNaPagina(html: string, titulo: string, margemMm = 20): void {
  const quadro = document.createElement('iframe')
  quadro.title = titulo
  quadro.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;border:0;background:#fff;z-index:2147483647'
  document.body.appendChild(quadro)
  const janela = quadro.contentWindow
  const documento = quadro.contentDocument
  if (!janela || !documento) {
    quadro.remove()
    throw new Error('Não foi possível mostrar o documento.')
  }
  documento.open()
  documento.write(molduraParaPreviaWeb(html, margemMm))
  documento.close()
  documento.getElementById('fechar')?.addEventListener('click', () => quadro.remove())
  documento.getElementById('imprimir')?.addEventListener('click', () => {
    // O nome sugerido para o arquivo PDF vem do título da página.
    const anterior = document.title
    document.title = titulo
    janela.focus()
    janela.print()
    document.title = anterior
  })
}
