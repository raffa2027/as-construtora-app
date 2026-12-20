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
