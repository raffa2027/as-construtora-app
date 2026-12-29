/**
 * O que não foi gravado junto com a obra nova. A obra é salva assim mesmo e a tela muda para a ficha dela,
 * que mostra o aviso: na tela do cadastro ele sumia no salvamento seguinte.
 */
export type AvisoDaObra = { empresa?: string; etapas?: string }

const avisos = new Map<string, AvisoDaObra>()

export function guardarAvisoDaObra(obraId: string, aviso: AvisoDaObra): void {
  if (aviso.empresa || aviso.etapas) avisos.set(obraId, aviso)
  else avisos.delete(obraId)
}

export const lerAvisoDaObra = (obraId: string): AvisoDaObra => avisos.get(obraId) ?? {}

export function apagarAvisoDaObra(obraId: string): void {
  avisos.delete(obraId)
}
