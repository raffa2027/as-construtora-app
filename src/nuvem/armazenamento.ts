import { supabase } from '@/nuvem/cliente'
import { prefixoDoCliente } from '@/nuvem/pastaDoCliente'

const BUCKET = 'as-obras'

/** Envia um arquivo ao Storage. Devolve o texto do erro, ou nulo se deu certo. */
export async function enviarBytes(caminho: string, bytes: Uint8Array, mime: string): Promise<string | null> {
  if (!supabase) return 'A nuvem não está configurada.'
  const prefixo = await prefixoDoCliente()
  if (prefixo === null) return 'Sem resposta da nuvem. Tente de novo.'
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  const { error } = await supabase.storage.from(BUCKET).upload(prefixo + caminho, buffer, { contentType: mime || 'application/octet-stream', upsert: true })
  return error ? error.message : null
}

/** Baixa um arquivo do Storage com o login de quem pede. Nulo se não existir ou não houver acesso. */
export async function baixarBytes(caminho: string): Promise<Uint8Array | null> {
  if (!supabase) return null
  const prefixo = await prefixoDoCliente()
  if (prefixo === null) return null
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(prefixo + caminho, 120)
  if (error || !data?.signedUrl) return null
  try {
    const resposta = await fetch(data.signedUrl)
    if (!resposta.ok) return null
    return new Uint8Array(await resposta.arrayBuffer())
  } catch {
    return null
  }
}
