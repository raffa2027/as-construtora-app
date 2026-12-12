import { useLocalSearchParams } from 'expo-router'
import { VerAnexoDoContrato } from '@/telas/ContratoTela'
import { parametro } from '@/ui/parametro'

export default function Pagina() {
  const { obraId, anexoId } = useLocalSearchParams<{ obraId: string; anexoId: string }>()
  return <VerAnexoDoContrato obraId={parametro(obraId)} anexoId={parametro(anexoId)} />
}
