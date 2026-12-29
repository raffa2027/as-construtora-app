import type { BaseDados, DiarioDeObra, Usuario } from '@/domain/tipos'

/** Só os diários lançados a partir daqui viram alerta: os anteriores já eram conhecidos. */
export const INICIO_DO_ALERTA_DE_DIARIO = '2026-12-29T16:45:00Z'

// A marca de "já abri" vai junto das leituras das conversas: é da própria pessoa e vale em todos os aparelhos dela.
const marcaDoDiario = (diarioId: string) => `diario:${diarioId}`

/** Diários novos de outra pessoa que o administrador ainda não abriu. */
export function diariosNaoVistos(base: Pick<BaseDados, 'diarios' | 'leiturasConversa'>, usuario: Usuario): DiarioDeObra[] {
  if (!usuario.administradorGeral) return []
  const vistas = new Set(base.leiturasConversa.filter((item) => item.usuarioId === usuario.id).map((item) => item.conversaId))
  return base.diarios.filter((diario) => diario.autorId !== usuario.id
    && Date.parse(diario.criadoEm) >= Date.parse(INICIO_DO_ALERTA_DE_DIARIO)
    && !vistas.has(marcaDoDiario(diario.id)))
}

/** Marca o diário como aberto. Sem alerta para apagar, devolve a mesma base. */
export function marcarDiarioVisto(base: BaseDados, usuarioId: string, diarioId: string, agora: string): BaseDados {
  const usuario = base.usuarios.find((item) => item.id === usuarioId)
  const diario = usuario && diariosNaoVistos(base, usuario).find((item) => item.id === diarioId)
  if (!diario) return base
  const conversaId = marcaDoDiario(diarioId)
  const marca = { id: `${usuarioId}:${conversaId}`, conversaId, obraId: diario.obraId, usuarioId, ate: agora }
  return { ...base, leiturasConversa: [...base.leiturasConversa, marca] }
}
