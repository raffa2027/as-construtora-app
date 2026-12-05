import { useLocalSearchParams } from 'expo-router'
import { VerArquivo } from '@/telas/ArquivoTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const params = useLocalSearchParams<{ revisaoId: string }>()
  return <VerArquivo revisaoId={parametro(params.revisaoId)} />
}
