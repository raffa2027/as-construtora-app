import { useLocalSearchParams } from 'expo-router'
import { DocumentoDoOrcamento } from '@/telas/DocumentoOrcamentoTela'

export default function Pagina() {
  const { obraId, etapaId } = useLocalSearchParams<{ obraId: string; etapaId: string }>()
  return <DocumentoDoOrcamento obraId={String(obraId)} etapaId={String(etapaId)} />
}
