import { useLocalSearchParams } from 'expo-router'
import { OrcamentoDaEtapa } from '@/telas/OrcamentoTelas'

export default function Pagina() {
  const { obraId, etapaId } = useLocalSearchParams<{ obraId: string; etapaId: string }>()
  return <OrcamentoDaEtapa obraId={String(obraId)} etapaId={String(etapaId)} />
}
