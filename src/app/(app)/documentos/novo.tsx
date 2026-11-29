import { useLocalSearchParams } from 'expo-router'
import { FormularioDocumento } from '@/telas/DocumentosTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const params = useLocalSearchParams<{ ambito?: string; obraId?: string }>()
  return <FormularioDocumento ambitoInicial={parametro(params.ambito)} obraIdInicial={parametro(params.obraId)} />
}
