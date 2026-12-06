import { useEffect } from 'react'
import { reagendar } from '@/dados/lembrete'
import { planoDeAvisos } from '@/domain/avisos'
import { useSessao } from '@/estado/sessao'
import { horaLocal, hojeLocal } from '@/telas/hoje'

/** Mantém as notificações deste aparelho de acordo com os dados. Não mostra nada. */
export function SincronizarAvisos() {
  const { base, usuario, perfil } = useSessao()
  const assinatura = base && usuario && perfil ? JSON.stringify(planoDeAvisos(base, usuario, perfil, hojeLocal(), horaLocal())) : ''
  useEffect(() => {
    if (assinatura) void reagendar(JSON.parse(assinatura)).catch(() => undefined)
  }, [assinatura])
  return null
}
