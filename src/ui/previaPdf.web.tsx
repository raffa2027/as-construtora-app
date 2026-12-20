/** Na web a janela de impressão do navegador já mostra o documento antes de imprimir ou salvar. */
export type Previa = { uri: string; html: string; titulo: string; aoEnviar: () => Promise<void> }
export function abrirPrevia(_previa: Previa) {}
export function PreviaDePdf() { return null }
