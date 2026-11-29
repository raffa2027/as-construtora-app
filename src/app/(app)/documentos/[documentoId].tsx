import { useLocalSearchParams } from 'expo-router'
import { DetalheDocumento } from '@/telas/DocumentosTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const params = useLocalSearchParams<{ documentoId: string }>()
  return <DetalheDocumento documentoId={parametro(params.documentoId)} />
}
