/**
 * Na impressão do navegador, o cabeçalho e o rodapé (endereço do site, título, data, número da página) só somem se a margem da página for zero.
 * Então a margem vira um espaço dentro do próprio documento, repetido no topo e no pé de cada página.
 */
export function molduraParaImpressaoWeb(html: string, margemMm = 20): string {
  const estilo = `table.moldura{width:100%;border-collapse:collapse;margin:0}table.moldura>thead>tr>td,table.moldura>tfoot>tr>td,table.moldura>tbody>tr>td{border:0;padding:0;text-align:left}.espaco{height:${margemMm}mm}@page{size:A4;margin:0}body{margin:0;padding:0 ${margemMm}mm}`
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
