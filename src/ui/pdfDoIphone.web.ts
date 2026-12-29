import html2canvas from 'html2canvas'
import { A4, cortesDePagina, montarPdf, type PaginaEmImagem } from '@/domain/pdfDeImagens'

/** Largura em que o documento é desenhado, em pixels: a de uma folha A4 sem as margens. */
const LARGURA = 700
const MARGEM = 40

/** No site instalado na tela de início, o iPhone ignora `window.print()`. `standalone` só existe nele e no iPad. */
export function semImpressao(): boolean {
  return (navigator as { standalone?: boolean }).standalone === true
}

export async function gerarArquivoPdf(html: string, titulo: string): Promise<File> {
  // Fora da vista, para o documento ter a largura da folha e não a do celular.
  const quadro = document.createElement('iframe')
  quadro.style.cssText = `position:fixed;top:0;left:-10000px;width:${LARGURA}px;height:1000px;border:0;background:#fff`
  document.body.appendChild(quadro)
  try {
    const documento = quadro.contentDocument!
    documento.open()
    documento.write(html.replace('</head>', '<style>body{display:flow-root;margin:0;padding:0 2px;background:#fff}</style></head>'))
    documento.close()
    await Promise.all([...documento.images].map((imagem) => imagem.complete ? null : new Promise((pronto) => { imagem.onload = pronto; imagem.onerror = pronto })))
    await documento.fonts?.ready
    const corpo = documento.body
    const altura = corpo.scrollHeight
    const topo = corpo.getBoundingClientRect().top
    const limites = [...corpo.querySelectorAll('tr,p,h1,h2,h3,h4,li,div,table,img')].map((item) => Math.ceil(item.getBoundingClientRect().bottom - topo))
    const porPagina = Math.floor(LARGURA * ((A4.altura - MARGEM * 2) / (A4.largura - MARGEM * 2)))
    const paginas: PaginaEmImagem[] = []
    // Uma foto por página: o iPhone não aceita desenhar um documento comprido de uma vez.
    for (const [inicio, fim] of cortesDePagina(limites, altura, porPagina)) {
      const tela = await html2canvas(corpo, { scale: 2, y: inicio, height: fim - inicio, width: LARGURA, windowWidth: LARGURA, backgroundColor: '#ffffff', useCORS: true, logging: false })
      const dados = atob(tela.toDataURL('image/jpeg', 0.92).split(',')[1])
      paginas.push({ jpeg: Uint8Array.from(dados, (letra) => letra.charCodeAt(0)), largura: tela.width, altura: tela.height })
    }
    const nome = `${titulo.replace(/[\\/:*?"<>|]+/g, '-')}.pdf`
    return new File([montarPdf(paginas, MARGEM) as BlobPart], nome, { type: 'application/pdf' })
  } finally {
    quadro.remove()
  }
}
