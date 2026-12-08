import { useLocalSearchParams } from 'expo-router'
import { EtapaCompletaTela } from '@/telas/OrcamentoTelas'

export default function Pagina() {
  const { obraId, etapaId } = useLocalSearchParams<{ obraId: string; etapaId: string }>()
  return <EtapaCompletaTela obraId={String(obraId)} etapaId={String(etapaId)} />
}
