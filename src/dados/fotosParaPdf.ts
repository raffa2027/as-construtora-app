import { File } from 'expo-file-system'
import { baixarFoto, uriLocalDaFoto } from '@/dados/fotos'
import type { ArquivoRevisao } from '@/domain/tipos'

/** Foto como texto embutido no HTML do PDF (o motor de impressão não lê arquivos do aparelho). Nulo se não foi possível ler. */
export async function fotosParaPdf(fotos: ArquivoRevisao[]): Promise<(string | null)[]> {
  const lista: (string | null)[] = []
  for (const foto of fotos) {
    try {
      const uri = uriLocalDaFoto(foto) ?? (await baixarFoto(foto))
      lista.push(uri ? `data:${foto.mime || 'image/jpeg'};base64,${await new File(uri).base64()}` : null)
    } catch {
      lista.push(null)
    }
  }
  return lista
}
