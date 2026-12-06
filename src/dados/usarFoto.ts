import { useEffect, useState } from 'react'
import { baixarFoto, uriLocalDaFoto } from '@/dados/fotos'
import type { ArquivoRevisao } from '@/domain/tipos'

/** Endereço para mostrar a foto: o do aparelho, ou, se veio de outro aparelho, o baixado da nuvem (nulo enquanto baixa). */
export function useUriDaFoto(foto: ArquivoRevisao): string | null {
  const [baixada, setBaixada] = useState<{ chave: string; uri: string } | null>(null)
  const direta = uriLocalDaFoto(foto)
  const chave = foto.caminhoRemoto ?? ''
  useEffect(() => {
    if (direta || !chave) return
    let vivo = true
    void baixarFoto(foto).then((uri) => {
      if (vivo && uri) setBaixada({ chave, uri })
    })
    return () => {
      vivo = false
    }
  }, [direta, chave, foto])
  return direta ?? (baixada?.chave === chave ? baixada.uri : null)
}
