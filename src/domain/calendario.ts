export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

/** Mês mostrado no calendário. `mes` vai de 1 a 12. */
export type MesDoCalendario = { ano: number; mes: number }

/** As semanas do mês, de domingo a sábado. As casas fora do mês vêm vazias (null). */
export function semanasDoMes({ ano, mes }: MesDoCalendario): (number | null)[][] {
  const primeiro = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay()
  const total = new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  const casas: (number | null)[] = [...Array<null>(primeiro).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)]
  while (casas.length % 7) casas.push(null)
  return Array.from({ length: casas.length / 7 }, (_, i) => casas.slice(i * 7, i * 7 + 7))
}

/** Anda `passo` meses para a frente ou para trás, virando o ano quando precisa. */
export function somarMeses({ ano, mes }: MesDoCalendario, passo: number): MesDoCalendario {
  const total = ano * 12 + (mes - 1) + passo
  return { ano: Math.floor(total / 12), mes: (total % 12) + 1 }
}

/** O dia escolhido no formato dos campos: dd/mm/aaaa. */
export function textoDaData(ano: number, mes: number, dia: number): string {
  return `${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}/${String(ano).padStart(4, '0')}`
}
