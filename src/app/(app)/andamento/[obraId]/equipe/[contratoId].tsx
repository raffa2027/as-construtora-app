import { useLocalSearchParams } from 'expo-router'
import { ContratoDeServico } from '@/telas/EquipeTecnicaTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, contratoId } = useLocalSearchParams<{ obraId: string; contratoId: string }>()
  return <ContratoDeServico obraId={parametro(obraId)} contratoId={parametro(contratoId)} />
}
