/** Os programas do site têm o conteúdo no nome: se a página publicada pede um que esta não carregou, saiu versão nova. */
export function temVersaoNova(paginaPublicada: string, carregados: string[]): boolean {
  const publicados = [...paginaPublicada.matchAll(/<script[^>]+src="(\/_expo\/static\/[^"]+\.js)"/g)].map((achado) => achado[1])
  return publicados.some((caminho) => !carregados.includes(caminho))
}
