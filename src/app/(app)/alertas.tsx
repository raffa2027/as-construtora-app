import { useLocalSearchParams } from 'expo-router'
import { Alertas } from '@/telas/AlertasTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const params = useLocalSearchParams<{ aba?: string }>()
  return <Alertas abaInicial={parametro(params.aba)} />
}
