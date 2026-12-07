import { useLocalSearchParams } from 'expo-router'
import { HistoricoDaEtapa } from '@/telas/HistoricoEtapaTela'

export default function Pagina() {
  const { obraId, etapaId } = useLocalSearchParams<{ obraId: string; etapaId: string }>()
  return <HistoricoDaEtapa obraId={String(obraId)} etapaId={String(etapaId)} />
}
