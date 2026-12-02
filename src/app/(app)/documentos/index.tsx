import { useLocalSearchParams } from 'expo-router'
import { ListaDocumentos } from '@/telas/DocumentosTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const params = useLocalSearchParams<{ ambito?: string; obraId?: string }>()
  return <ListaDocumentos ambitoInicial={parametro(params.ambito)} obraIdInicial={parametro(params.obraId)} />
}
