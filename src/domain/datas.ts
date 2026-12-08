export function interpretarData(texto: string): string | null | 'invalida' {
  const t = texto.trim()
  if (!t) return null
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t)
  if (!m) return 'invalida'
  const dia = Number(m[1])
  const mes = Number(m[2])
  const ano = Number(m[3])
  const dt = new Date(Date.UTC(ano, mes - 1, dia))
  if (dt.getUTCFullYear() !== ano || dt.getUTCMonth() !== mes - 1 || dt.getUTCDate() !== dia) return 'invalida'
  return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

export function formatarDataIso(iso: string | null | undefined): string {
  if (!iso) return ''
  const [ano, mes, dia] = iso.slice(0, 10).split('-')
  if (!ano || !mes || !dia) return ''
  return `${dia}/${mes}/${ano}`
}

export function formatarDataHora(iso: string): string {
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return iso
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(data)
}

export function interpretarNumero(texto: string): number | null | 'invalido' {
  const t = texto.trim().replace(/\s/g, '')
  if (!t) return null
  let normal = t
  if (t.includes(',') && t.includes('.')) normal = t.replace(/\./g, '').replace(',', '.')
  else if (t.includes(',')) normal = t.replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) normal = t.replace(/\./g, '')
  if (!/^\d+(\.\d+)?$/.test(normal)) return 'invalido'
  const n = Number(normal)
  if (!Number.isFinite(n)) return 'invalido'
  return n
}

export function formatarNumero(n: number | null | undefined, casas = 2): string {
  if (n === null || n === undefined) return ''
  return n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
}

export function formatarMoeda(n: number | null | undefined): string {
  if (n === null || n === undefined) return ''
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function compararPt(a: string, b: string): number {
  return a.localeCompare(b, 'pt-BR', { sensitivity: 'base', numeric: true })
}

/** Máscara dd/mm/aaaa, preenchida enquanto a pessoa digita só os números. */
export function mascararData(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 8)
  if (d.length <= 2) return d
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
}

/** Aviso imediato enquanto digita: dia 00 ou acima de 31, mês 00 ou acima de 12, ou data que não existe. */
export function erroDaDataDigitada(texto: string): string | undefined {
  const t = texto.trim()
  if (!t) return undefined
  const dia = t.length >= 2 ? Number(t.slice(0, 2)) : null
  const mes = t.length >= 5 ? Number(t.slice(3, 5)) : null
  if (dia !== null && (dia < 1 || dia > 31)) return 'Dia inválido.'
  if (mes !== null && (mes < 1 || mes > 12)) return 'Mês inválido.'
  if (t.length === 10 && interpretarData(t) === 'invalida') return 'Essa data não existe.'
  return undefined
}

/** Problema que impede de sair do campo: erro imediato ou data ainda incompleta. Vazio é permitido. */
export function erroAoSairDaData(texto: string): string | undefined {
  const t = texto.trim()
  if (!t) return undefined
  return erroDaDataDigitada(t) ?? (t.length < 10 ? 'Complete a data: dia/mês/ano.' : undefined)
}

/** Máscara de valor em reais: só os números entram e os dois últimos viram centavos. 12345 vira 123,45. */
export function mascararValor(texto: string): string {
  const d = texto.replace(/\D/g, '').replace(/^0+/, '').slice(0, 14)
  if (!d) return ''
  const cheio = d.padStart(3, '0')
  const inteiro = cheio.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${inteiro},${cheio.slice(-2)}`
}

/**
 * Máscara de quantidade: digita o número do jeito natural (3 fica 3; 3,5 fica 3,5), com até duas casas.
 * O ponto vale como vírgula. Ao sair do campo, a quantidade é completada para o formato 0,00.
 */
export function mascararQuantidade(texto: string): string {
  const limpo = texto.replace(/[^\d,.]/g, '').replace(/\./g, ',')
  const [inteiro = '', ...resto] = limpo.split(',')
  const sem_zeros = inteiro.replace(/^0+(?=\d)/, '').slice(0, 9)
  if (resto.length === 0) return sem_zeros
  return `${sem_zeros || '0'},${resto.join('').slice(0, 2)}`
}

/** Lê a quantidade digitada. Vazio ou incompleto (como "3,") conta pelo que já dá para entender. */
export function lerQuantidade(texto: string): number {
  const lido = interpretarNumero(texto.replace(/,$/, ''))
  return typeof lido === 'number' ? lido : 0
}

/** O que falta para o texto digitado chegar a 0,00: "3" pede ",00", "3," pede "00", "3,5" pede "0". */
export function sufixoDaQuantidade(texto: string): string {
  if (!texto) return ''
  const posicao = texto.indexOf(',')
  if (posicao < 0) return ',00'
  return '0'.repeat(Math.max(0, 2 - (texto.length - posicao - 1)))
}

/** A quantidade no formato 0,00, sem separador de milhar, para o campo continuar editável. */
export function quantidadeParaTexto(valor: number): string {
  return valor > 0 ? valor.toFixed(2).replace('.', ',') : ''
}

/** Máscara hh:mm: digita só números. */
export function mascararHora(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 4)
  return d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : d
}

export function erroDaHora(texto: string): string | undefined {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(texto) ? undefined : 'informe a hora no formato 00:00, até 23:59.'
}
