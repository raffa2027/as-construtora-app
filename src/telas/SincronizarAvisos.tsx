import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect } from 'react'
import { Alert } from 'react-native'
import { lembreteDisponivel, lembreteLigado, ligarLembrete, reagendar } from '@/dados/lembrete'
import { planoDeAvisos } from '@/domain/avisos'
import { useSessao } from '@/estado/sessao'
import { horaLocal, hojeLocal } from '@/telas/hoje'

const CHAVE_PERGUNTA = 'as-obras.perguntou-avisos.v1'

/**
 * Mantém as notificações deste aparelho de acordo com os dados. Na primeira entrada de cada pessoa
 * neste aparelho, pergunta uma vez se quer receber os avisos (o sistema ainda pede a permissão).
 */
export function SincronizarAvisos() {
  const { base, usuario, perfil } = useSessao()
  const assinatura = base && usuario && perfil ? JSON.stringify(planoDeAvisos(base, usuario, perfil, hojeLocal(), horaLocal())) : ''
  useEffect(() => {
    if (assinatura) void reagendar(JSON.parse(assinatura)).catch(() => undefined)
  }, [assinatura])

  const usuarioId = usuario?.id ?? null
  const pronto = Boolean(assinatura)
  useEffect(() => {
    if (!lembreteDisponivel || !usuarioId || !pronto) return
    let cancelado = false
    void (async () => {
      if ((await AsyncStorage.getItem(CHAVE_PERGUNTA)) === usuarioId) return
      if (await lembreteLigado()) return
      if (cancelado) return
      await AsyncStorage.setItem(CHAVE_PERGUNTA, usuarioId)
      Alert.alert(
        'Avisos da obra',
        'Quer receber neste celular os avisos de visita, avanço e prazo das etapas? Depois o celular vai pedir a sua permissão.',
        [
          { text: 'Agora não', style: 'cancel' },
          { text: 'Permitir', onPress: () => void ligarLembrete(JSON.parse(assinatura || '[]')).catch(() => undefined) },
        ],
      )
    })()
    return () => {
      cancelado = true
    }
    // Pergunta uma vez por pessoa; mudanças no plano não repetem a pergunta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuarioId, pronto])
  return null
}
