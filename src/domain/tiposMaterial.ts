import { chaveDoMaterial, podeCorrigirMateriais, podeEditarMateriais } from '@/domain/pedidos'
import type { Resultado } from '@/domain/operacoes'
import type { BaseDados, Relogio, TipoMaterial } from '@/domain/tipos'

/**
 * Tipos de material (cimento, areia, aço…). Mesma regra da lista de materiais: quem lança pedidos cria um tipo novo;
 * renomear, excluir e classificar os materiais que já existem é de quem aprova (o administrador).
 */

export const tiposOrdenados = (base: Pick<BaseDados, 'tiposMaterial'>): TipoMaterial[] => [...base.tiposMaterial].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

export const materiaisDoTipo = (base: Pick<BaseDados, 'materiais'>, tipoId: string): number => base.materiais.filter((item) => item.tipoId === tipoId).length

/** Material em uso que ainda não tem um tipo válido. */
export function materiaisSemTipo(base: Pick<BaseDados, 'materiais' | 'tiposMaterial'>) {
  const validos = new Set(base.tiposMaterial.map((item) => item.id))
  return base.materiais.filter((item) => !item.tipoId || !validos.has(item.tipoId)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

export function salvarTipoMaterial(base: BaseDados, autorId: string, entrada: { id?: string | null; nome: string }, relogio: Relogio): Resultado {
  if (!podeEditarMateriais(base, autorId)) return { ok: false, erro: 'Você não tem permissão para cadastrar tipos de material.' }
  if (entrada.id && !podeCorrigirMateriais(base, autorId)) return { ok: false, erro: 'Só o administrador altera um tipo que já existe.' }
  const nome = entrada.nome.trim().replace(/\s+/g, ' ')
  const erro = !nome ? 'Informe o nome do tipo.' : base.tiposMaterial.some((item) => item.id !== entrada.id && chaveDoMaterial(item.nome) === chaveDoMaterial(nome)) ? 'Este tipo já existe.' : null
  if (erro) return { ok: false, erro, erros: { nomeDoTipo: erro } }
  if (entrada.id && !base.tiposMaterial.some((item) => item.id === entrada.id)) return { ok: false, erro: 'Tipo não encontrado.' }
  const tipo: TipoMaterial = { id: entrada.id || relogio.novoId(), nome }
  const tiposMaterial = entrada.id ? base.tiposMaterial.map((item) => (item.id === tipo.id ? tipo : item)) : [...base.tiposMaterial, tipo]
  return { ok: true, id: tipo.id, base: { ...base, tiposMaterial } }
}

export function excluirTipoMaterial(base: BaseDados, autorId: string, tipoId: string): Resultado {
  if (!podeCorrigirMateriais(base, autorId)) return { ok: false, erro: 'Só o administrador exclui um tipo.' }
  if (!base.tiposMaterial.some((item) => item.id === tipoId)) return { ok: false, erro: 'Tipo não encontrado.' }
  const usados = materiaisDoTipo(base, tipoId)
  if (usados > 0) return { ok: false, erro: `Este tipo tem ${usados} ${usados === 1 ? 'material' : 'materiais'}. Troque o tipo deles na Lista de materiais antes de excluir.` }
  return { ok: true, base: { ...base, tiposMaterial: base.tiposMaterial.filter((item) => item.id !== tipoId) } }
}

/** Grava de uma vez os tipos conferidos. Quem ficar sem escolha continua sem tipo. */
export function classificarMateriais(base: BaseDados, autorId: string, escolhas: Record<string, string>): Resultado {
  if (!podeCorrigirMateriais(base, autorId)) return { ok: false, erro: 'Só o administrador classifica os materiais que já existem.' }
  const validos = new Set(base.tiposMaterial.map((item) => item.id))
  if (!Object.values(escolhas).some((id) => validos.has(id))) return { ok: false, erro: 'Escolha o tipo de pelo menos um material.' }
  const materiais = base.materiais.map((item) => (validos.has(escolhas[item.id] ?? '') ? { ...item, tipoId: escolhas[item.id]! } : item))
  return { ok: true, base: { ...base, materiais } }
}

// A ordem importa: o mais específico vem antes ("telha cerâmica" é telha, "eletroduto" é elétrica).
const PISTAS: [RegExp, string][] = [
  [/argamassa|rejunte/, 'Argamassa'], [/bloco estrutural/, 'Bloco estrutural'], [/telha|cumeeira/, 'Telhas'], [/bloco|tijolo/, 'Bloco cerâmico'],
  [/porcelanato|ceramica|revestimento|azulejo|\bpiso\b/, 'Revestimento'], [/eletroduto|disjuntor|tomada|interruptor|\bfio\b|\bcabo\b/, 'Elétrica'],
  [/vaso|lavatorio|torneira|\bcuba\b|chuveiro|bacia sanitaria/, 'Louças e metais'], [/\bpvc\b|\btubo\b|\bcano\b|joelho|registro|sifao|caixa d.?agua/, 'Hidráulica'],
  [/metalon|perfil metalico|terca/, 'Estrutura metálica'], [/vergalhao|\baco\b|ca.?50|ca.?60|arame|malha|trelica/, 'Aço'],
  [/madeira|tabua|caibro|compensado|sarrafo|ripa/, 'Madeira'], [/tinta|massa corrida|selador|lixa/, 'Pintura'],
  [/cimento/, 'Cimento'], [/\bareia\b/, 'Areia'], [/\bbrita\b|pedrisco/, 'Brita'],
]

/** O tipo que o nome do material indica, entre os cadastrados. Nulo quando não dá para saber. */
export function sugerirTipo(nomeDoMaterial: string, tipos: TipoMaterial[]): string | null {
  const nome = chaveDoMaterial(nomeDoMaterial)
  const pista = PISTAS.find(([padrao]) => padrao.test(nome))
  if (!pista) return null
  return tipos.find((item) => chaveDoMaterial(item.nome) === chaveDoMaterial(pista[1]))?.id ?? null
}
