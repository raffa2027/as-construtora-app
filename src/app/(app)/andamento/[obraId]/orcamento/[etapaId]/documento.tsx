import { useLocalSearchParams } from 'expo-router'
import { DocumentoDoOrcamento } from '@/telas/DocumentoOrcamentoTela'

export default function Pagina() {
  const { obraId, etapaId, andamento } = useLocalSearchParams<{ obraId: string; etapaId: string; andamento?: string }>()
  return <DocumentoDoOrcamento obraId={String(obraId)} etapaId={String(etapaId)} incluirAndamento={andamento === '1'} />
}
