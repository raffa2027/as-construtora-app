import { baixarFoto, uriLocalDaFoto } from '@/dados/fotos'
import type { ArquivoRevisao } from '@/domain/tipos'

/** No navegador, a foto já tem endereço que a janela de impressão entende (data:, blob: ou https:). */
export async function fotosParaPdf(fotos: ArquivoRevisao[]): Promise<(string | null)[]> {
  const lista: (string | null)[] = []
  for (const foto of fotos) {
    try {
      lista.push(uriLocalDaFoto(foto) ?? (await baixarFoto(foto)))
    } catch {
      lista.push(null)
    }
  }
  return lista
}
