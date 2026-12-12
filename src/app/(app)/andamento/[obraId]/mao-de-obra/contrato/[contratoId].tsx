import { useLocalSearchParams } from 'expo-router'
import { ContratoDeEmpreitada } from '@/telas/ContratoTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, contratoId } = useLocalSearchParams<{ obraId: string; contratoId: string }>()
  return <ContratoDeEmpreitada obraId={parametro(obraId)} contratoId={parametro(contratoId)} />
}
