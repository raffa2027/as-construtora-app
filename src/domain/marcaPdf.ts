import { nomeDaEmpresa } from '@/domain/aparencia'
import { logoPara } from '@/domain/imagens'
import type { BaseDados } from '@/domain/tipos'

const escapar = (texto: string) => texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** A marca no alto dos PDFs: a logomarca quadrada (a completa) ou, sem ela, a horizontal; sem ela, o nome em texto; sem os dois, nada. */
export function marcaDoPdf(base: Pick<BaseDados, 'logo' | 'aparencia'>, altura: string): string {
  const imagem = logoPara('login', base.logo)
  const nome = escapar(nomeDaEmpresa(base))
  if (imagem) return `<img src="data:${imagem.mime};base64,${imagem.base64}" alt="${nome}" style="height:${altura};max-width:240px;object-fit:contain;object-position:left;display:block"/>`
  return nome ? `<strong style="font-size:16px">${nome}</strong>` : ''
}
