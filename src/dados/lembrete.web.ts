/** No navegador não há lembrete agendado. */
export const lembreteDisponivel = false
export const horaDoLembrete = '16h'

export async function lembreteLigado(): Promise<boolean> {
  return false
}

export async function ligarLembrete(_dias: number[]): Promise<boolean> {
  return false
}

export async function desligarLembrete(): Promise<void> {}
