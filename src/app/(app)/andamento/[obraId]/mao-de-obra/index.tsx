import { useLocalSearchParams } from 'expo-router'
import { MaoDeObra } from '@/telas/MaoDeObraTela'

export default function Pagina() {
  const { obraId } = useLocalSearchParams<{ obraId: string }>()
  return <MaoDeObra obraId={String(obraId)} />
}
