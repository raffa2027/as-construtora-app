/** Data de hoje neste aparelho, em aaaa-mm-dd. */
export function hojeLocal(): string {
  const agora = new Date()
  const dois = (n: number) => String(n).padStart(2, '0')
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`
}

/** Hora de agora neste aparelho, em hh:mm. */
export function horaLocal(): string {
  const agora = new Date()
  const dois = (n: number) => String(n).padStart(2, '0')
  return `${dois(agora.getHours())}:${dois(agora.getMinutes())}`
}
