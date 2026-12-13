import { useLocalSearchParams } from 'expo-router'
import { VerAnexoDoServico } from '@/telas/EquipeTecnicaTelas'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, anexoId } = useLocalSearchParams<{ obraId: string; anexoId: string }>()
  return <VerAnexoDoServico obraId={parametro(obraId)} anexoId={parametro(anexoId)} />
}
