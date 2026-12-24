import { semAcento } from '@/domain/estrutura'
import type { AmbitoDocumento, BaseDados } from '@/domain/tipos'

/** Categoria de despesa oferecida como tipo de documento. `nome` é o nome que o tipo vai ter; `rotulo` é o da lista. */
export type TipoSugerido = { categoriaId: string; nome: string; rotulo: string }

/**
 * Categorias de despesa que ainda não viraram tipo de documento neste âmbito.
 * Ficam de fora as desativadas, as automáticas (vêm de outros módulos) e as que já têm tipo com o mesmo nome.
 */
export function tiposDasCategorias(base: Pick<BaseDados, 'gruposDespesa' | 'categoriasDespesa' | 'tiposDocumento'>, ambito: AmbitoDocumento): TipoSugerido[] {
  const uso = ambito === 'OBRA' ? 'obra' : 'empresa'
  const grupos = base.gruposDespesa.filter((grupo) => !grupo.inativo && (grupo.uso === uso || grupo.uso === 'ambos'))
  const categorias = base.categoriasDespesa.filter((item) => !item.inativo && !item.automatica && grupos.some((grupo) => grupo.id === item.grupoId))
  const vezes = new Map<string, number>()
  for (const item of categorias) vezes.set(semAcento(item.nome), (vezes.get(semAcento(item.nome)) ?? 0) + 1)
  const existentes = new Set(base.tiposDocumento.filter((tipo) => tipo.ambito === ambito).map((tipo) => semAcento(tipo.nome)))
  return categorias
    .map((item) => {
      const grupo = grupos.find((g) => g.id === item.grupoId)!.nome
      const rotulo = `${grupo} · ${item.nome}`
      // Nome repetido em mais de um grupo, como "Outros", leva o grupo junto para não confundir.
      const nome = vezes.get(semAcento(item.nome))! > 1 || semAcento(item.nome) === 'outros' ? rotulo : item.nome
      return { categoriaId: item.id, nome, rotulo }
    })
    .filter((item) => !existentes.has(semAcento(item.nome)))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'))
}
