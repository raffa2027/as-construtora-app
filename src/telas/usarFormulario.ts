import { useRouter } from 'expo-router'
import { useState } from 'react'
import { sincronizarImagens } from '@/dados/imagensRemotas'
import { confirmarGravacao } from '@/ui/confirmacao'
import { useSessao } from '@/estado/sessao'
import { nuvemLigada } from '@/nuvem/cliente'
import type { Resultado } from '@/domain/operacoes'

export function useFormulario() {
  const sessao = useSessao()
  const router = useRouter()
  const [erro, setErro] = useState<string | null>(null)
  const [erros, setErros] = useState<Record<string, string>>({})
  const [salvando, setSalvando] = useState(false)

  /** Devolve `true` só se a alteração foi mesmo gravada. Quem fecha um formulário depois de salvar deve conferir isso, senão o erro some junto com a tela. */
  async function executar(resultado: Resultado, destino?: string, mensagem?: string): Promise<boolean> {
    if (!resultado.ok) {
      // Apaga e põe de novo, para o mesmo aviso aparecer (e a tela rolar até ele) a cada tentativa.
      setErro(null)
      await new Promise((continuar) => setTimeout(continuar, 0))
      setErro(resultado.erro)
      setErros(resultado.erros ?? {})
      return false
    }
    setSalvando(true)
    setErro(null)
    try {
      const sincronizada = await sincronizarImagens(resultado.base, { buscar: false })
      await sessao.persistir(sincronizada)
      confirmarGravacao(mensagem)
      if (destino === 'ficar') return true
      if (destino) router.replace(destino)
      else if (router.canGoBack()) router.back()
      else router.replace('/')
      return true
    } catch (falha) {
      setErro(nuvemLigada && falha instanceof Error && falha.message ? falha.message : 'Não foi possível gravar neste aparelho.')
      return false
    } finally {
      setSalvando(false)
    }
  }

  return { ...sessao, erro, erros, salvando, executar, setErro }
}
