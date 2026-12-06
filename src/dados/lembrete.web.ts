import type { AvisoAgendado } from '@/domain/avisos'

/** No navegador não há notificação agendada. */
export const lembreteDisponivel = false

export async function lembreteLigado(): Promise<boolean> {
  return false
}

export async function ligarLembrete(_plano: AvisoAgendado[]): Promise<boolean> {
  return false
}

export async function reagendar(_plano: AvisoAgendado[]): Promise<void> {}

export async function desligarLembrete(): Promise<void> {}
