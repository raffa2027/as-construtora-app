import AsyncStorage from '@react-native-async-storage/async-storage'
import { usePathname } from 'expo-router'
import { useEffect, useRef } from 'react'
import { avisarAgora } from '@/dados/lembrete'
import { avisosDeMensagens } from '@/domain/conversas'
import { useSessao } from '@/estado/sessao'

const chaveDaPessoa = (usuarioId: string) => `as-obras.avisos-mensagens.v1.${usuarioId}`

/**
 * Quando chega uma mensagem com o aplicativo aberto, mostra uma notificação neste aparelho.
 * Não avisa da conversa que já está na tela, e só funciona se a pessoa ligou as notificações em Alertas.
 */
export function NotificarMensagens() {
  const { base, usuario } = useSessao()
  const usuarioId = usuario?.id ?? null
  const assinatura = base && usuarioId ? JSON.stringify(avisosDeMensagens(base, usuarioId)) : ''
  const caminho = usePathname()
  const onde = useRef(caminho)
  useEffect(() => {
    onde.current = caminho
  }, [caminho])

  useEffect(() => {
    if (!usuarioId || !assinatura) return
    let ativo = true
    const atuais = JSON.parse(assinatura) as ReturnType<typeof avisosDeMensagens>
    void (async () => {
      const guardado = await AsyncStorage.getItem(chaveDaPessoa(usuarioId))
      // A primeira vez neste aparelho não avisa do que já estava lá.
      const jaMostrados = guardado ? new Set(JSON.parse(guardado) as string[]) : null
      if (!ativo) return
      await AsyncStorage.setItem(chaveDaPessoa(usuarioId), JSON.stringify(atuais.map((item) => item.chave)))
      if (!jaMostrados) return
      for (const aviso of atuais) {
        if (jaMostrados.has(aviso.chave) || aviso.rota === onde.current) continue
        await avisarAgora(aviso.titulo, aviso.corpo).catch(() => undefined)
      }
    })().catch(() => undefined)
    return () => { ativo = false }
  }, [usuarioId, assinatura])
  return null
}
