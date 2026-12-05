import { useLocalSearchParams } from 'expo-router'
import { PaginaDocumentosDaObra } from '@/telas/DocumentosTelas'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <PaginaDocumentosDaObra obraId={String(obraId)} />
}
