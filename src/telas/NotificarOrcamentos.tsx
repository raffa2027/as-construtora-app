import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect } from 'react'
import { avisarAgora } from '@/dados/lembrete'
import { avisosDeOrcamento, avisosNovos } from '@/domain/avisosOrcamento'
import { useSessao } from '@/estado/sessao'

const chaveDaPessoa = (usuarioId: string) => `as-obras.avisos-orcamento.v1.${usuarioId}`

/**
 * Quando chega um orçamento para aprovar (ou volta um devolvido) com o aplicativo aberto, mostra uma notificação neste aparelho.
 * Só avisa de coisa nova, e só se a pessoa ligou as notificações em Alertas.
 */
export function NotificarOrcamentos() {
  const { base, usuario } = useSessao()
  const usuarioId = usuario?.id ?? null
  const assinatura = base && usuarioId ? JSON.stringify(avisosDeOrcamento(base, usuarioId)) : ''

  useEffect(() => {
    if (!usuarioId || !assinatura) return
    let ativo = true
    const atuais = JSON.parse(assinatura) as ReturnType<typeof avisosDeOrcamento>
    void (async () => {
      const guardado = await AsyncStorage.getItem(chaveDaPessoa(usuarioId))
      const jaMostrados = guardado ? (JSON.parse(guardado) as string[]) : null
      if (!ativo) return
      await AsyncStorage.setItem(chaveDaPessoa(usuarioId), JSON.stringify(atuais.map((item) => item.chave)))
      for (const aviso of avisosNovos(atuais, jaMostrados)) await avisarAgora(aviso.titulo, aviso.corpo).catch(() => undefined)
    })().catch(() => undefined)
    return () => { ativo = false }
  }, [usuarioId, assinatura])
  return null
}
