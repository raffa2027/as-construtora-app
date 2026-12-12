import { useLocalSearchParams } from 'expo-router'
import { PagamentosDeEmpreitada } from '@/telas/PagamentosEmpreitadaTela'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <PagamentosDeEmpreitada obraId={String(obraId)} />
}
