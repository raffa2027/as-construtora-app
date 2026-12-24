import { semAcento } from '@/domain/estrutura'
import type { AmbitoDocumento, BaseDados } from '@/domain/tipos'

/** Uma subcategoria de despesa oferecida como tipo de documento. */
export type SubcategoriaComoTipo = {
  categoriaId: string
  rotulo: string
  /** Nome que o tipo tem, ou vai ter quando for criado. */
  nome: string
  /** Tipo já cadastrado com esse nome; null quando ainda vai ser criado. */
  tipoId: string | null
}

export type CategoriaComoTipo = { id: string; nome: string; subcategorias: SubcategoriaComoTipo[] }

/**
 * As categorias de despesa do âmbito, com as subcategorias, para escolher o tipo do documento.
 * Ficam de fora as desativadas, as automáticas (vêm de outros módulos) e as que têm um tipo desativado.
 */
export function categoriasComoTipos(base: Pick<BaseDados, 'gruposDespesa' | 'categoriasDespesa' | 'tiposDocumento'>, ambito: AmbitoDocumento): CategoriaComoTipo[] {
  const uso = ambito === 'OBRA' ? 'obra' : 'empresa'
  // A nota de compra de material se anexa no recebimento do pedido, não nos documentos.
  const grupos = base.gruposDespesa.filter((grupo) => !grupo.inativo && grupo.id !== 'gd-materiais' && (grupo.uso === uso || grupo.uso === 'ambos'))
  const validas = base.categoriasDespesa.filter((item) => !item.inativo && !item.automatica && grupos.some((grupo) => grupo.id === item.grupoId))
  const vezes = new Map<string, number>()
  for (const item of validas) vezes.set(semAcento(item.nome), (vezes.get(semAcento(item.nome)) ?? 0) + 1)
  const tipos = new Map(base.tiposDocumento.filter((tipo) => tipo.ambito === ambito).map((tipo) => [semAcento(tipo.nome), tipo]))
  const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR')

  return [...grupos].sort(porNome).map((grupo) => ({
    id: grupo.id,
    nome: grupo.nome,
    subcategorias: validas
      .filter((item) => item.grupoId === grupo.id)
      .sort(porNome)
      .flatMap((item) => {
        // Nome repetido em mais de uma categoria, como "Outros", leva a categoria junto para não confundir.
        const repetido = vezes.get(semAcento(item.nome))! > 1 || semAcento(item.nome) === 'outros'
        const nome = repetido ? `${grupo.nome} · ${item.nome}` : item.nome
        const tipo = tipos.get(semAcento(nome))
        if (tipo && !tipo.ativo) return []
        return [{ categoriaId: item.id, rotulo: item.nome, nome, tipoId: tipo?.id ?? null }]
      }),
  })).filter((grupo) => grupo.subcategorias.length > 0)
}
