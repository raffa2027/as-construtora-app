import { useLocalSearchParams } from 'expo-router'
import { MateriaisPorTipoTela } from '@/telas/MateriaisPorTipoTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <MateriaisPorTipoTela obraId={parametro(obraId)} />
}
