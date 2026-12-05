import { useLocalSearchParams } from 'expo-router'
import { TiposDocumento } from '@/telas/DocumentosTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const params = useLocalSearchParams<{ ambito?: string }>()
  return <TiposDocumento ambito={parametro(params.ambito) === 'EMPRESA' ? 'EMPRESA' : 'OBRA'} />
}
