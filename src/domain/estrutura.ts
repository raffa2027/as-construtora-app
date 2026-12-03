import type { EstruturaObra } from '@/domain/tipos'

/** O que a pessoa digita na estrutura do prédio. Os números ficam como texto até validar. */
export type EntradaEstrutura = {
  blocos: string[]
  subsolos: string
  andares: string
  cobertura: boolean
  andaresExtras: string[]
}

const MAX_SUBSOLOS = 10
const MAX_ANDARES = 100

export function estruturaVazia(): EstruturaObra {
  return { blocos: [], subsolos: 0, andares: 0, cobertura: false, andaresExtras: [] }
}

export function entradaEstruturaVazia(): EntradaEstrutura {
  return { blocos: [], subsolos: '0', andares: '0', cobertura: false, andaresExtras: [] }
}

export function entradaDaEstrutura(estrutura: EstruturaObra | undefined): EntradaEstrutura {
  const e = estrutura ?? estruturaVazia()
  return {
    blocos: [...e.blocos],
    subsolos: String(e.subsolos),
    andares: String(e.andares),
    cobertura: e.cobertura,
    andaresExtras: [...e.andaresExtras],
  }
}

/** Tira espaços sobrando, inclusive no meio do nome. */
export function limparNome(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim()
}

/** Chave para comparar nomes sem se importar com acento, maiúscula ou espaço. "Térreo" e "terreo" dão a mesma chave. */
export function semAcento(texto: string): string {
  return limparNome(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR')
}

/** Lista de andares gerada pela estrutura: subsolos, térreo, andares, cobertura e os extras escritos à mão. */
export function opcoesDeAndar(estrutura: EstruturaObra | undefined): string[] {
  const e = estrutura ?? estruturaVazia()
  const lista: string[] = []
  for (let n = e.subsolos; n >= 1; n -= 1) lista.push(`Subsolo ${n}`)
  lista.push('Térreo')
  for (let n = 1; n <= e.andares; n += 1) lista.push(`${n}º andar`)
  if (e.cobertura) lista.push('Cobertura')
  return [...lista, ...e.andaresExtras]
}

export function opcoesDeBloco(estrutura: EstruturaObra | undefined): string[] {
  return [...(estrutura ?? estruturaVazia()).blocos]
}

/** Se a unidade já tem um valor antigo fora da lista, ele continua aparecendo para não sumir da tela. */
export function opcoesComValorAtual(opcoes: string[], atual: string): string[] {
  const valor = atual.trim()
  if (!valor || opcoes.includes(valor)) return opcoes
  return [...opcoes, valor]
}

/** Devolve o texto oficial da lista quando a pessoa escreveu igual, sem acento ou com outra caixa. */
export function textoOficial(opcoes: string[], texto: string): string | undefined {
  const chave = semAcento(texto)
  if (!chave) return undefined
  return opcoes.find((opcao) => semAcento(opcao) === chave)
}

function inteiro(texto: string, maximo: number): number | null {
  const t = texto.trim()
  if (!/^\d+$/.test(t)) return null
  const n = Number(t)
  return n <= maximo ? n : null
}

function repetido(nomes: string[]): boolean {
  const vistos = new Set<string>()
  for (const nome of nomes) {
    const chave = semAcento(nome)
    if (vistos.has(chave)) return true
    vistos.add(chave)
  }
  return false
}

export function lerEstrutura(entrada: EntradaEstrutura): { ok: true; estrutura: EstruturaObra } | { ok: false; erro: string } {
  const subsolos = inteiro(entrada.subsolos, MAX_SUBSOLOS)
  if (subsolos === null) return { ok: false, erro: `Subsolos: informe um número de 0 a ${MAX_SUBSOLOS}.` }
  const andares = inteiro(entrada.andares, MAX_ANDARES)
  if (andares === null) return { ok: false, erro: `Andares: informe um número de 0 a ${MAX_ANDARES}.` }
  const blocos = entrada.blocos.map(limparNome).filter(Boolean)
  if (repetido(blocos)) return { ok: false, erro: 'Há dois blocos com o mesmo nome.' }
  const extras = entrada.andaresExtras.map(limparNome).filter(Boolean)
  const gerados = opcoesDeAndar({ blocos: [], subsolos, andares, cobertura: entrada.cobertura, andaresExtras: [] })
  if (repetido(extras)) return { ok: false, erro: 'Há dois andares extras com o mesmo nome.' }
  const existente = extras.find((extra) => gerados.some((gerado) => semAcento(gerado) === semAcento(extra)))
  if (existente) return { ok: false, erro: `O andar "${existente}" já está na lista. Tire-o dos andares extras.` }
  return { ok: true, estrutura: { blocos, subsolos, andares, cobertura: entrada.cobertura, andaresExtras: extras } }
}

/** Leitura sem erro, só para mostrar as listas enquanto a pessoa ainda digita. */
export function estruturaDaEntrada(entrada: EntradaEstrutura): EstruturaObra {
  return {
    blocos: entrada.blocos.map(limparNome).filter(Boolean),
    subsolos: inteiro(entrada.subsolos, MAX_SUBSOLOS) ?? 0,
    andares: inteiro(entrada.andares, MAX_ANDARES) ?? 0,
    cobertura: entrada.cobertura,
    andaresExtras: entrada.andaresExtras.map(limparNome).filter(Boolean),
  }
}
