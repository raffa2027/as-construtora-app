/** O quadrado da imagem que vira a foto de perfil: centro em pixels da imagem e o quanto se ampliou. */
export type Recorte = { x: number; y: number; zoom: number }

export const ZOOM_MAXIMO = 4

/** Lado do quadrado, em pixels da imagem. Sem ampliar, é o menor lado. */
export function ladoDoRecorte(largura: number, altura: number, zoom: number): number {
  return Math.min(largura, altura) / zoom
}

/** Segura o zoom e o centro para o quadrado nunca sair da imagem. */
export function ajustarRecorte(recorte: Recorte, largura: number, altura: number): Recorte {
  const zoom = Math.min(ZOOM_MAXIMO, Math.max(1, recorte.zoom))
  const meio = ladoDoRecorte(largura, altura, zoom) / 2
  return {
    zoom,
    x: Math.min(largura - meio, Math.max(meio, recorte.x)),
    y: Math.min(altura - meio, Math.max(meio, recorte.y)),
  }
}

/** O dedo arrastou a foto (em pontos da tela, num quadro de lado `quadro`): o recorte anda ao contrário. */
export function arrastarRecorte(recorte: Recorte, dx: number, dy: number, quadro: number, largura: number, altura: number): Recorte {
  const escala = ladoDoRecorte(largura, altura, recorte.zoom) / quadro
  return ajustarRecorte({ ...recorte, x: recorte.x - dx * escala, y: recorte.y - dy * escala }, largura, altura)
}
