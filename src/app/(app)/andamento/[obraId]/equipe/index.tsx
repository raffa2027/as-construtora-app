import { useLocalSearchParams } from 'expo-router'
import { ListaEquipeTecnica } from '@/telas/EquipeTecnicaTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <ListaEquipeTecnica obraId={parametro(obraId)} />
}
