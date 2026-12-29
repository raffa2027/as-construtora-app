import { useEffect } from 'react'

export type FotoEscolhida = { nomeArquivo: string; mime: string; base64: string; tamanho: number }
export type PropsAjusteDeFoto = { foto: FotoEscolhida | null; onUsar: (foto: FotoEscolhida) => void; onCancelar: () => void }

/** No app instalado pela loja, o próprio celular recorta a foto da câmera; a da galeria entra como está. */
export function AjusteDeFoto({ foto, onUsar }: PropsAjusteDeFoto) {
  useEffect(() => {
    if (foto) onUsar(foto)
  }, [foto, onUsar])
  return null
}
