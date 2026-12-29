import { supabase } from '@/nuvem/cliente'

/**
 * Onde ficam os arquivos do cliente de quem está logado: os do primeiro cliente, na raiz (já estavam lá);
 * os dos outros, em c/<cliente>/. Os dados guardam o caminho sem essa parte, que só entra na hora de falar com o Storage.
 */
let guardada: { usuarioId: string; prefixo: string } | null = null

export async function prefixoDoCliente(): Promise<string | null> {
  if (!supabase) return null
  try {
    const { data } = await supabase.auth.getSession()
    const usuarioId = data.session?.user.id
    if (!usuarioId) return null
    if (guardada?.usuarioId === usuarioId) return guardada.prefixo
    const resposta = await supabase.rpc('cliente_atual')
    if (resposta.error || typeof resposta.data !== 'string' || !resposta.data) return null
    const prefixo = resposta.data === 'cliente-1' ? '' : `c/${resposta.data}/`
    guardada = { usuarioId, prefixo }
    return prefixo
  } catch {
    return null
  }
}
