import { useEffect, useState } from 'react'
import type { Usuario } from '@/domain/tipos'
import { nuvemLigada } from '@/nuvem/cliente'
import { prefixoDoCliente } from '@/nuvem/pastaDoCliente'

/**
 * O dono do aplicativo é o administrador geral do cliente 1: só ele publica a tabela SINAPI, que vale para todos.
 * O servidor confere de novo. Nulo enquanto não se sabe. Sem nuvem, o aparelho é de uma empresa só.
 */
export function useEhDono(usuario: Usuario | null | undefined): boolean | null {
  const [resposta, setResposta] = useState<{ id: string; dono: boolean } | null>(null)
  const admin = Boolean(usuario?.administradorGeral)
  const id = nuvemLigada && admin ? usuario!.id : null
  useEffect(() => {
    if (!id) return
    let vivo = true
    // O cliente 1 é o único sem pasta própria nos arquivos.
    void prefixoDoCliente().then((prefixo) => {
      if (vivo) setResposta({ id, dono: prefixo === '' })
    })
    return () => {
      vivo = false
    }
  }, [id])
  if (!admin) return false
  if (!nuvemLigada) return true
  return resposta?.id === id ? resposta.dono : null
}
